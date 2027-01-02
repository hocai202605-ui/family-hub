import { NextRequest, NextResponse } from "next/server";
import { requireApiAccess } from "@/lib/auth";
import { auditUsername } from "@/lib/audit";
import { emptyProfile, habitKey, initialHabits } from "@/lib/health";
import { prisma } from "@/lib/prisma";
import { vietnamToday } from "@/lib/vietnam-date";
import { dateFromKey, formatDateKey } from "../growth/growth-utils";
import { query, remove, write } from "./health-utils";

export const dynamic = "force-dynamic";
const invalid = () => NextResponse.json({ error: "Kiểm tra lại thông tin đã nhập." }, { status: 400 });
const missing = () => NextResponse.json({ error: "Không tìm thấy bản ghi." }, { status: 404 });
const ok = () => NextResponse.json({ ok: true });
function failure(error: unknown) {
  const pending = error instanceof Error && "code" in error && error.code === "P2021";
  return NextResponse.json({ error: pending ? "Chưa khởi tạo bảng Sức khỏe. Cần áp dụng migration family_health." : "Không thể truy cập dữ liệu sức khỏe. Vui lòng thử lại." }, { status: 500 });
}

export async function GET(req: NextRequest) {
  const auth = await requireApiAccess(req, "health");
  if ("response" in auth) return auth.response;
  const result = query.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!result.success) return invalid();
  const { member, month } = result.data;
  const start = dateFromKey(month + "-01");
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
  try {
    const [profile, days, records, latest] = await Promise.all([
      prisma.healthProfile.findUnique({ where: { member }, select: {
        customHabits: true, blood: true, allergies: true, notes: true, runGoal: true, waterGoal: true, bedtime: true, wakeTime: true,
      } }),
      prisma.healthDay.findMany({
        where: { member, OR: [{ date: { gte: start, lt: end } }, { date: dateFromKey(vietnamToday()) }] },
        select: { date: true, habits: true, sports: true, runTenths: true, waterQuarters: true, sleepStart: true, sleepEnd: true, weight: true },
        orderBy: { date: "desc" },
      }),
      prisma.healthRecord.findMany({
        where: { member }, orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        select: { id: true, date: true, kind: true, title: true, details: true, status: true },
      }),
      prisma.healthDay.findFirst({
        where: { member, weight: { not: null } }, orderBy: { date: "desc" }, select: { weight: true, date: true },
      }),
    ]);
    const serialize = <T extends { date: Date }>(row: T) => ({ ...row, date: formatDateKey(row.date) });
    return NextResponse.json({
      profile: profile ?? emptyProfile, days: days.map(serialize), records: records.map(serialize), latest: latest && serialize(latest),
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return failure(error); }
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAccess(req, "health");
  if ("response" in auth) return auth.response;
  const result = write.safeParse(await req.json().catch(() => null));
  if (!result.success) return invalid();
  const item = result.data;
  const { member } = item;
  const updatedBy = auditUsername(auth.user);
  const audit = { createdBy: updatedBy, updatedBy };
  try {
    if (item.type === "profile" || item.type === "targets") {
      const { type, member: key, ...values } = item;
      await prisma.healthProfile.upsert({
        where: { member: key }, create: { member, ...values, ...audit }, update: { ...values, updatedBy },
      });
      return ok();
    }
    const date = dateFromKey(item.type === "water" ? vietnamToday() : item.date);
    if (item.type === "medical") {
      const values = { date, title: item.title, kind: item.kind, details: item.details, status: item.status };
      if (item.id) {
        const updated = await prisma.healthRecord.updateMany({ where: { id: item.id, member }, data: { ...values, updatedBy } });
        return updated.count ? ok() : missing();
      }
      await prisma.healthRecord.create({ data: { member, ...values, ...audit } });
      return NextResponse.json({ ok: true }, { status: 201 });
    }
    if (item.type === "water" && item.delta < 0) {
      await prisma.healthDay.updateMany({
        where: { member, date, waterQuarters: { gt: 0 } }, data: { waterQuarters: { decrement: 1 }, updatedBy },
      });
      return ok();
    }
    const values = item.type === "activity" ? { sports: item.sports, runTenths: item.runTenths, habits: item.habits }
      : item.type === "weight" ? { weight: item.weight }
      : item.type === "sleep" ? { sleepStart: item.sleepStart, sleepEnd: item.sleepEnd } : {};
    const dayWrite = {
      where: { member_date: { member, date } },
      create: { member, date, ...values, ...audit, waterQuarters: item.type === "water" ? 1 : 0 },
      update: { ...values, updatedBy, ...(item.type === "water" ? { waterQuarters: { increment: 1 } } : {}) },
    };
    const custom = item.type === "activity" ? item.habits?.map(h => h.name).filter(name => !initialHabits.includes(name)) : [];
    if (custom?.length) {
      await prisma.$transaction(async tx => {
        const profile = await tx.healthProfile.upsert({
          where: { member }, create: { member, ...audit }, update: { updatedBy }, select: { customHabits: true },
        });
        const known = new Set(profile.customHabits.map(habitKey));
        const added = custom.filter(name => !known.has(habitKey(name)));
        if (added.length) await tx.healthProfile.update({ where: { member }, data: { customHabits: { push: added } } });
        await tx.healthDay.upsert(dayWrite);
      });
    } else await prisma.healthDay.upsert(dayWrite);
    return ok();
  } catch (error) { return failure(error); }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireApiAccess(req, "health");
  if ("response" in auth) return auth.response;
  const result = remove.safeParse(await req.json().catch(() => null));
  if (!result.success) return invalid();
  const item = result.data;
  const { member } = item;
  try {
    const changed = item.type === "medical"
      ? await prisma.healthRecord.deleteMany({ where: { member, id: item.id } })
      : await prisma.healthDay.updateMany({
          where: { member, date: dateFromKey(item.date) },
          data: { sports: [], habits: [], runTenths: 0, updatedBy: auditUsername(auth.user) },
        });
    return changed.count ? ok() : missing();
  } catch (error) { return failure(error); }
}
