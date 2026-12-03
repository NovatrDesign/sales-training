import NextAuth from "next-auth";
import { authConfig } from "./auth.config";

export default NextAuth(authConfig).auth;

export const config = { matcher: ["/learn/:path*", "/train/:path*", "/admin/:path*"] };
