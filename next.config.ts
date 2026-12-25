import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [{ source:'/lectura/:path*', headers:[
      {key:'Cache-Control',value:'private, no-store, max-age=0'},
      {key:'Referrer-Policy',value:'no-referrer'},
      {key:'X-Robots-Tag',value:'noindex, nofollow, noarchive'},
    ]}];
  },
  outputFileTracingIncludes: { '/api/instagram/cron': ['./public/zodiac-backgrounds/*.png', './public/fonts/EBGaramond-*.ttf', './public/daily-horoscope/*.png'] },
};

export default nextConfig;

