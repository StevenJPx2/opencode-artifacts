import type { APIRoute } from "astro"
import { env } from "cloudflare:workers"
import { handleList } from "../../artifacts.ts"

export const GET: APIRoute = ({ request }) => handleList(env.ARTIFACTS, env.WRITE_TOKEN, request)
