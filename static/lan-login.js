(() => {
  const form = document.getElementById("loginForm");
  const input = document.getElementById("password");
  const button = document.getElementById("loginButton");
  const message = document.getElementById("message");
  if (!form || !input || !button || !message) return;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const password = input.value;
    if (!password) return;
    button.disabled = true;
    message.textContent = "正在验证…";
    try {
      const response = await fetch("/api/lan/login", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      let payload = null;
      try { payload = await response.json(); } catch { /* ignore */ }
      if (!response.ok) {
        throw new Error(payload?.error || `登录失败（${response.status}）`);
      }
      location.replace("/");
    } catch (error) {
      message.textContent = error.message || "登录失败";
      input.select();
      button.disabled = false;
    }
  });

  input.addEventListener("input", () => {
    if (message.textContent) message.textContent = "";
  });
})();
