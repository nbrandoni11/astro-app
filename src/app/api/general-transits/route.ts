import {generateGeneralTransits} from "@/lib/general-transits-core";
export async function GET(req: Request) { return generateGeneralTransits(req); }
