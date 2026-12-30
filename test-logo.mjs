const S = "IO5C4PCYSEKL6YVD6MF6LRKOCT3R47CP";
const url = "/api/uploads/logo-bcfd566ff2575b8d.png";
(async () => {
  const login = await fetch(`http://localhost:3001/api/${S}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "admin", password: "Genkey@2026" }),
  });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const cur = await (await fetch(`http://localhost:3001/api/${S}/settings`, { headers: { Cookie: cookie } })).json();
  console.log("before", cur.settings.logoSvg);
  const put = await fetch(`http://localhost:3001/api/${S}/settings`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ ...cur.settings, logoSvg: url, faviconUrl: url, logoText: "VDM2FA" }),
  });
  const d = await put.json();
  console.log("after", put.status, d.settings.logoSvg, d.settings.faviconUrl, d.settings.logoText);
})();
