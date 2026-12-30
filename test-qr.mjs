(async () => {
  const r = await fetch("http://localhost:3001/api/qr", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ secret: "AAJCTIWKJIBMOOS4U67Y3IRN2YH54BV7", issuer: "VDM2FA.COM", account: "dragonoverson@gmail.com", digits: 6, period: 30 }),
  });
  const d = await r.json();
  console.log("QR", r.status, d.uri);
})();
