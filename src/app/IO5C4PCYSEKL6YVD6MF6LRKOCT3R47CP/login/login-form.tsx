"use client";

import { useEffect } from "react";

export default function LoginForm() {
  useEffect(() => {
    const form = document.getElementById("adm-login-form") as HTMLFormElement | null;
    if (!form) return;
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const err = document.getElementById("adm-login-error");
      const btn = form.querySelector("button[type=submit]") as HTMLButtonElement | null;
      if (err) err.textContent = "";
      if (btn) { btn.disabled = true; btn.textContent = "Đang đăng nhập..."; }
      try {
        const res = await fetch("/api/IO5C4PCYSEKL6YVD6MF6LRKOCT3R47CP/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username: (form.elements.namedItem("username") as HTMLInputElement).value,
            password: (form.elements.namedItem("password") as HTMLInputElement).value,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Đăng nhập thất bại");
        window.location.href = "/IO5C4PCYSEKL6YVD6MF6LRKOCT3R47CP";
      } catch (error) {
        if (err) err.textContent = error instanceof Error ? error.message : "Đăng nhập thất bại";
        if (btn) { btn.disabled = false; btn.textContent = "Đăng nhập"; }
      }
    });
  }, []);
  return null;
}
