const r = await fetch('http://127.0.0.1:3000/salud').catch(() => null);
process.exit(r?.ok ? 0 : 1);
