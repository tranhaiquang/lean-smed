import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const dynamic = 'force-static';

export async function GET() {
  const html = await readFile(join(process.cwd(), 'index.html'), 'utf8');
  if (/window\.SMED_SEED\s*=\s*(?!null;)\S/.test(html)) {
    throw new Error('Remove the private SMED seed before publishing.');
  }
  const key = process.env.NEXT_PUBLIC_VAPID_KEY || '';
  if (key && !/^[\w-]{87}$/.test(key)) throw new Error('Invalid public VAPID key');
  return new Response(html.replace('<!-- SMED_WEB_PUSH -->',
    `<meta name="smed-vapid" content="${key}"><link rel="manifest" href="/manifest.webmanifest">`), {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}
