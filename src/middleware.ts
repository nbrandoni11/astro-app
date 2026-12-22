import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function middleware(request: NextRequest) {
    // Sample assets committed during development must not become publicly accessible.
    if (request.nextUrl.pathname.startsWith("/instagram-preview-sample/")) return new NextResponse("Not found", { status: 404 });
    // Branch previews inherit the project's existing database credentials. Until a
    // separate preview database exists, expose only the read-only diagnostic.
    if (process.env.VERCEL_ENV === "preview") {
        const path = request.nextUrl.pathname;
        // Only Vercel's protected preview domains, not custom domains which may bypass SSO.
        if (!request.nextUrl.hostname.endsWith(".vercel.app") && !(process.env.NODE_ENV === "development" && ["localhost", "127.0.0.1"].includes(request.nextUrl.hostname))) return new NextResponse("Not found", { status: 404 });
        if (path.startsWith("/instagram-generated/") || path.startsWith("/_next/") || path === "/favicon.ico") return NextResponse.next();
        // Review only the public visual landing on this protected Git preview.
        // The page skips its daily-reading API request in preview, and all
        // account, payment, write and API routes remain blocked.
        if (process.env.VERCEL_GIT_COMMIT_REF === "feature/landing-planetarium-editorial"
            && (request.method === "GET" || request.method === "HEAD")
            && ["/", "/id-astral-horizontal.png", "/id-astral-favicon.png", "/id-astral-mark.png"].includes(path)) return NextResponse.next();
        return new NextResponse("Preview aislado: ruta no disponible", { status: 404 });
    }
    if (!/^\/(panel|login|auth)(\/|$)/.test(request.nextUrl.pathname)) return NextResponse.next();
    let response = NextResponse.next({
        request,
    });

    const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
            cookies: {
                getAll() {
                    return request.cookies.getAll();
                },
                setAll(cookiesToSet) {
                    cookiesToSet.forEach(({ name, value, options }) =>
                        response.cookies.set(name, value, options)
                    );
                },
            },
        }
    );

    await supabase.auth.getUser();

    return response;
}

export const config = {
    matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};

