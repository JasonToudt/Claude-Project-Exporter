// Export Claude project knowledge files -> one ZIP per project.
// Run in the DevTools console on a logged-in https://claude.ai tab.
// No external libraries (claude.ai's CSP blocks CDN scripts), so the ZIP is built by hand (store, no compression).
(async () => {
  const raw = prompt("Project names or UUIDs, comma-separated (blank = current project):", "") ?? "";
  const fromUrl = location.pathname.match(/\/project\/([0-9a-f-]{36})/i)?.[1];
  const TARGETS = raw.trim() ? raw.split(",").map((s) => s.trim()).filter(Boolean)
                             : fromUrl ? [fromUrl] : [];
  if (!TARGETS.length) { console.error("❌ No projects given and not on a project page."); return; }
  const DELAY_MS = 1500; // gap between downloads so the browser doesn't drop any
  const BINARY_EXT = /\.(pdf|docx?|xlsx?|pptx?|png|jpe?g|gif|webp)$/i;

  // ---------- helpers ----------
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const api = async (path) => {
    const r = await fetch(`https://claude.ai/api${path}`, { credentials: "include" });
    if (!r.ok) throw new Error(`${r.status} ${r.statusText} on ${path}`);
    return r.json();
  };
  const asList = (x) => (Array.isArray(x) ? x : x?.data || x?.projects || x?.documents || []);
  const getCookie = (n) =>
    document.cookie.split("; ").find((c) => c.startsWith(n + "="))?.split("=")[1];
  const safe = (s) =>
    (s || "").replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").replace(/\s+/g, " ").trim().slice(0, 150) || "untitled";
  const norm = (s) => (s || "").trim().toLowerCase();
  const matches = (p, t) => p.uuid === t || norm(p.name) === norm(t);
  const enc = new TextEncoder();

  // ---------- minimal ZIP writer (store-only, UTF-8 names) ----------
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  const crc32 = (b) => {
    let c = 0xffffffff;
    for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };

  function buildZip(entries) {
    const d = new Date();
    const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const parts = [], central = [];
    let offset = 0;
    for (const { name, data } of entries) {
      const nb = enc.encode(name);
      const crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
      lh.setUint16(8, 0, true); lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true);
      lh.setUint16(26, nb.length, true); lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), nb, data);

      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true);
      ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true); ch.setUint16(12, dosTime, true);
      ch.setUint16(14, dosDate, true); ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true);
      ch.setUint32(24, data.length, true); ch.setUint16(28, nb.length, true);
      ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), nb);
      offset += 30 + nb.length + data.length;
    }
    const cdSize = central.reduce((s, p) => s + p.length, 0);
    const eocd = new DataView(new ArrayBuffer(22));
    eocd.setUint32(0, 0x06054b50, true);
    eocd.setUint16(8, entries.length, true); eocd.setUint16(10, entries.length, true);
    eocd.setUint32(12, cdSize, true); eocd.setUint32(16, offset, true);
    return new Blob([...parts, ...central, new Uint8Array(eocd.buffer)], { type: "application/zip" });
  }

  function download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href: url, download: filename });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  }

  // ---------- find the org that holds these projects ----------
  const orgIds = [];
  const cookieOrg = getCookie("lastActiveOrg");
  if (cookieOrg) orgIds.push(decodeURIComponent(cookieOrg));
  try {
    for (const o of asList(await api("/organizations"))) if (!orgIds.includes(o.uuid)) orgIds.push(o.uuid);
  } catch (e) { console.warn("Could not list orgs:", e.message); }

  let orgId = null, projects = [];
  for (const id of orgIds) {
    try {
      const list = asList(await api(`/organizations/${id}/projects`));
      if (TARGETS.some((t) => list.some((p) => matches(p, t)))) { orgId = id; projects = list; break; }
    } catch (e) { console.warn(`Org ${id}: ${e.message}`); }
  }
  if (!orgId) { console.error("❌ None of the target projects were found in any accessible org."); return; }
  console.log(`✅ Org ${orgId} — ${projects.length} projects visible`);

  // ---------- export each project ----------
  const summary = [];
  for (const target of TARGETS) {
    const proj = projects.find((p) => matches(p, target));
    if (!proj) {
      console.warn(`⚠️ Not found: "${target}". Visible names:`, projects.map((p) => p.name));
      summary.push({ project: target, status: "NOT FOUND" });
      continue;
    }
    try {
      const folder = safe(proj.name);
      const docs = asList(await api(`/organizations/${orgId}/projects/${proj.uuid}/docs`));
      const entries = [];
      const used = new Map();
      const unique = (n) => {
        const k = n.toLowerCase(), c = used.get(k) || 0;
        used.set(k, c + 1);
        return c ? n.replace(/(\.[^.]*)?$/, (ext) => ` (${c})${ext || ""}`) : n;
      };

      // Project instructions, if the API returns them
      try {
        const detail = await api(`/organizations/${orgId}/projects/${proj.uuid}`);
        if (detail?.prompt_template?.trim())
          entries.push({ name: `${folder}/_project_instructions.md`, data: enc.encode(detail.prompt_template) });
      } catch { /* optional */ }

      for (const [i, doc] of docs.entries()) {
        let name = safe(doc.file_name || doc.name || `document_${i + 1}`);
        if (BINARY_EXT.test(name)) name += ".txt";       // endpoint returns extracted text, not the original binary
        else if (!/\.[a-z0-9]{1,6}$/i.test(name)) name += ".md";
        entries.push({ name: `${folder}/${unique(name)}`, data: enc.encode(doc.content ?? "") });
      }

      entries.push({
        name: `${folder}/_manifest.json`,
        data: enc.encode(JSON.stringify({
          project: proj.name, project_uuid: proj.uuid, org_uuid: orgId,
          exported_at: new Date().toISOString(),
          documents: docs.map((d) => ({
            file_name: d.file_name, uuid: d.uuid, created_at: d.created_at, chars: (d.content || "").length,
          })),
        }, null, 2)),
      });

      download(buildZip(entries), `${folder}.zip`);
      console.log(`📦 ${proj.name}: ${docs.length} files`);
      summary.push({ project: proj.name, status: "OK", files: docs.length });
      await sleep(DELAY_MS);
    } catch (e) {
      console.error(`❌ ${target}: ${e.message}`);
      summary.push({ project: target, status: "ERROR: " + e.message });
    }
  }
  console.table(summary);
})();
