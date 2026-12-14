const SteamUser = require('steam-user'); const fs = require('fs');
const c = new SteamUser({ dataDirectory: null, enablePicsCache: false });
const [,, app, id, manifest, out] = process.argv;
c.on('error', (e) => { console.log('error', e.message); process.exit(1); });
c.logOn({ anonymous: true });
c.on('loggedOn', async () => {
  console.log('logged on anon');
  try {
    const m = await c.getManifest(+app, +app, manifest, 'public');
    console.log('manifest files', m.manifest.files.length, m.manifest.files.slice(0, 10).map((f) => `${f.filename} ${f.size}`));
    fs.mkdirSync(out, { recursive: true });
    for (const f of m.manifest.files) { if (f.flags & 64) continue; await c.downloadFile(+app, +app, f, `${out}/${f.filename.replace(/[\\/]/g, '_')}`); console.log('got', f.filename); }
    process.exit(0);
  } catch (e) { console.log('FAIL', e.message); process.exit(2); }
});
setTimeout(() => { console.log('timeout'); process.exit(3); }, 90000);
