import {generateDailyImages} from "@/lib/daily-images-core";
export const runtime = "nodejs";
export async function GET(req: Request) { return generateDailyImages(req); }
