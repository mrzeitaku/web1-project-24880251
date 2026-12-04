// ===============================
// 24880251 - Trần Đình Sang
// KHAI BÁO RECAPTCHA (Google reCAPTCHA Enterprise)
// ===============================
const RECAPTCHA_PROJECT_ID = "web1-project-24880251";
const RECAPTCHA_API_KEY = "AIzaSyCKvh64_XIjuHX7O9tiXE0kojDmaJZQsSQ";
const RECAPTCHA_SITE_KEY = "6Ldh9j4uAAAAAKcSBtiKexMvi4O1I44MwJMBuNo2";
const RECAPTCHA_URL = `https://recaptchaenterprise.googleapis.com/v1/projects/${RECAPTCHA_PROJECT_ID}/assessments?key=${RECAPTCHA_API_KEY}`;
const RECAPTCHA_ACTION = "submit";

// ===============================
// KHAI BÁO SUPABASE
// ===============================
const SUPABASE_URL = "https://ukvzojslpvbcxpqbkugh.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_lcOzo4K2UXUS09g5loccyg_7d0KQtub";

const { createClient } = supabase;

// Create a single supabase client for interacting with your database
const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ===============================
// Utilities functions
// ===============================

// Hàm lấy giá trị input từ form
function getValue(form, selector) {
  return form.querySelector(selector)?.value?.trim() ?? "";
}

// Hàm parse số nguyên dương
function parsePositiveInt(value) {
  if (value == null) return null;
  const n = Number.parseInt(value, 10);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function getIntQueryParam(key) {
  const value = new URLSearchParams(window.location.search).get(key);
  const n = Number.parseInt(value, 10);
  return Number.isNaN(n) ? null : n;
}

// Các hàm RECAPTCHA
function showRecaptchaError() {
  showToast("error", "Error: Can not verify Recaptcha!");
}

async function verifyRecaptcha(action = RECAPTCHA_ACTION) {
  // Lấy token từ grecaptcha (wrap callback-based ready -> Promise)
  const token = await new Promise((resolve, reject) => {
    try {
      grecaptcha.enterprise.ready(async () => {
        try {
          const t = await grecaptcha.enterprise.execute(RECAPTCHA_SITE_KEY, {
            action: action,
          });
          resolve(t);
        } catch (err) {
          reject(err);
        }
      });
    } catch (err) {
      reject(err);
    }
  });

  const payload = {
    event: {
      token,
      siteKey: RECAPTCHA_SITE_KEY,
      expectedAction: action,
    },
  };

  const res = await fetch(RECAPTCHA_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload),
  });

  // Nếu muốn chặt chẽ hơn: throw khi HTTP != 2xx
  // if (!res.ok) throw new Error(`Recaptcha request failed: ${res.status}`);

  const result = await res.json();
  return Boolean(result?.tokenProperties?.valid);
}

async function withRecaptcha(
  handler,
  action = RECAPTCHA_ACTION,
  onFail = showRecaptchaError,
) {
  try {
    const ok = await verifyRecaptcha(action);
    if (!ok) throw new Error("Can not verify recaptcha!");
    await handler();
  } catch (err) {
    console.log("recaptcha NOT...");
    console.error(err);
    onFail();
  }
}
// ===============================
//  HÀM RENDER VIEW
// ===============================

function renderView(templateId, viewId, data, precompiled = true) {
  let template;
  if (precompiled) {
    template = Handlebars.templates[`${templateId}`];
  } else {
    let source = document.querySelector(`#${templateId}`).innerHTML;
    template = Handlebars.compile(source);
  }

  document.querySelector(`#${viewId}`).innerHTML = template({ data });
}

// ===============================
// SET ACTIVE HEADER VA FOOTER MENU LINK
// ===============================
function setActiveLink(menu = "header") {
  document.querySelectorAll(`${menu} a:not(.isLogin)`).forEach((link) => {
    if (link.pathname == document.location.pathname) {
      link.classList.add("active");
      link.setAttribute("aria-current", "page");
    }
  });
}

(async function () {
  setActiveLink("header");
  setActiveLink("footer");
})();

// ===============================
// AUTH FUNCTIONS
// ===============================

// Đăng ký (demo)
async function signUp(email, password, name) {
  let { data, error } = await client.auth.signUp({
    email,
    password,
  });

  if (error) throw error;

  ({ error } = await client.from("users").insert({ id: data.user.id, name }));

  if (error) throw error;

  return data;
}

// Đăng nhập email + password
async function login(email, password) {
  const { data, error } = await client.auth.signInWithPassword({
    email,
    password,
  });

  if (error) throw error;
  return data;
}

// Đăng xuất
async function logout() {
  const { error } = await client.auth.signOut();
  if (error) throw error;
}

// Lấy session hiện tại (client side)
async function getCurrentSession() {
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  return data.session;
}

// ===============================
// UI BINDING THEO TỪNG TRANG
// ===============================

// Button logout
function handleLogoutButton() {
  document.querySelectorAll(".logout-btn").forEach((logoutBtn) => {
    logoutBtn.addEventListener("click", async () => {
      try {
        await logout();
        // initAuthUI(null);
      } catch (err) {
        alert(`Logout Error: ${err.message}`);
      }
    });
  });
}

// Profile Form
function handleProfileForm() {
  let profileForm = document.querySelector("#profile-form");
  if (profileForm) {
    profileForm.addEventListener("submit", async (e) => {
      e.preventDefault();

      const form = e.target;
      const name = getValue(form, "#user-name");
      const id = getValue(form, "#user-id");
      if (!name && !id) return;

      let message = e.target.querySelector("#user-message");
      await withRecaptcha(async () => {
        try {
          await updateUserProfile(id, name);
          message.innerText = "";
          document.querySelector("#close-btn").click();
        } catch (error) {
          console.error(error);
          message.innerText = error.message;
        }
      }, "UPDATE");
    });
  }
}

// ===============================
// BẢO VỆ TRANG & HIỂN THỊ USER
// ===============================
function toggleHidden(selector, shouldHide) {
  document.querySelectorAll(selector).forEach((el) => {
    el.classList.toggle("hidden", shouldHide);
  });
}

function setValueIfExists(selector, value) {
  const el = document.querySelector(selector);
  if (el) el.value = value ?? "";
}

async function initAuthUI(session) {
  const isLoggedIn = Boolean(session?.user);

  // UI: login/logout
  toggleHidden(".isLogout", isLoggedIn);
  toggleHidden(".isLogin", !isLoggedIn);

  if (!isLoggedIn) return;

  const { id, email } = session.user;

  // Fill basic user info
  setValueIfExists("#user-email", email);
  setValueIfExists("#user-id", id);

  // Fetch profile (name)
  const profile = await fetchUserProfile(id);
  setValueIfExists("#user-name", profile?.name);
}

async function redirectIfIsLogin() {
  const returnUrl =
    document.referrer &&
    document.referrer.search("login.html") < 0 &&
    document.referrer.search("register.html") < 0
      ? document.referrer
      : "blogs.html";

  const session = await getCurrentSession();

  if (session) {
    window.location.replace(returnUrl);
    return;
  }
}

// ===============================
// LẮNG NGHE THAY ĐỔI AUTH STATE
// ===============================
client.auth.onAuthStateChange((event, session) => {
  // console.log("Auth event:", event, session);

  // Có thể xử lý UI realtime tại đây nếu muốn
  // ví dụ: TOKEN_REFRESHED, SIGNED_IN, SIGNED_OUT...
  initAuthUI(session);
});

(async function initPage() {
  try {
    // const session = await getCurrentSession();
    // initAuthUI(session);

    handleLogoutButton();
    handleProfileForm();
  } catch (err) {
    console.error("Init auth UI error:", err);
  }
})();
