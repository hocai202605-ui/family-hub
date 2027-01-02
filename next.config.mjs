/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    return [
      { source: "/calendar", destination: "/personal-growth", permanent: false },
      { source: "/calendar/yearly", destination: "/personal-growth/yearly", permanent: false },
    ];
  },
};

export default nextConfig;
