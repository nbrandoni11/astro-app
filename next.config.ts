import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: { '/api/instagram/cron': ['./public/zodiac-backgrounds/*.png', './public/fonts/EBGaramond-*.ttf', './public/daily-horoscope/*.png'] },
};

export default nextConfig;
