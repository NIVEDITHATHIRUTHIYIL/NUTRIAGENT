/* ═══════════════════════════════════════════
   NutriWise – AI Nutrition Agent
   Powered by Google Gemini 2.5 Flash
═══════════════════════════════════════════ */

const GEMINI_MODEL = "gemini-2.5-flash";
const GEMINI_API   = "https://generativelanguage.googleapis.com/v1beta/models";

// ── State ──────────────────────────────────
localStorage.removeItem("nutriwise_api_key");
let apiKey = "AQ.Ab8RN6IYxKXoxqCtg20qLFDvQczTCkmmggJczlak7fNlsk37Uw";
let chatHistory = [];          // { role: "user"|"model", parts: [{text}] }

// ── DOM refs ──────────────────────────────
const apiKeyInput    = document.getElementById("apiKeyInput");
const saveKeyBtn     = document.getElementById("saveKeyBtn");
const keyStatus      = document.getElementById("keyStatus");
const chatWindow     = document.getElementById("chatWindow");
const chatInput      = document.getElementById("chatInput");
const sendBtn        = document.getElementById("sendBtn");
const loadingOverlay = document.getElementById("loadingOverlay");

// Food Analyzer
const foodInput    = document.getElementById("foodInput");
const analyzeBtn   = document.getElementById("analyzeBtn");
const analyzeResult= document.getElementById("analyzeResult");

// Meal Planner
const calorieGoal  = document.getElementById("calorieGoal");
const dietType     = document.getElementById("dietType");
const planDays     = document.getElementById("planDays");
const allergies    = document.getElementById("allergies");
const planBtn      = document.getElementById("planBtn");
const planResult   = document.getElementById("planResult");

// Tips
const tipsResult   = document.getElementById("tipsResult");

// ── Init ──────────────────────────────────
if (apiKey) {
  apiKeyInput.value = "••••••••••••••••";
  keyStatus.textContent = "✓ Key loaded";
  keyStatus.className = "key-status ok";
}

// ── API Key management ────────────────────
saveKeyBtn.addEventListener("click", () => {
  const val = apiKeyInput.value.trim();
  if (!val || val.startsWith("•")) {
    keyStatus.textContent = "No change.";
    keyStatus.className = "key-status";
    return;
  }
  apiKey = val;
  localStorage.setItem("nutriwise_api_key", apiKey);
  apiKeyInput.value = "••••••••••••••••";
  keyStatus.textContent = "✓ Saved!";
  keyStatus.className = "key-status ok";
  setTimeout(() => {
    keyStatus.textContent = "✓ Key loaded";
  }, 2000);
});

// ── Tab navigation ─────────────────────────
document.querySelectorAll(".nav-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    const tab = btn.dataset.tab;
    document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`tab-${tab}`).classList.add("active");
  });
});

// ── Gemini API call ───────────────────────
async function callGemini(contents, systemInstruction = "") {
  if (!apiKey) throw new Error("No API key set. Enter your Gemini API key in the sidebar.");

  const body = {
    contents,
    generationConfig: {
      temperature:     1.0,
      maxOutputTokens: 8192,
    }
  };

  if (systemInstruction) {
    body.systemInstruction = { parts: [{ text: systemInstruction }] };
  }

  const url = `${GEMINI_API}/${GEMINI_MODEL}:generateContent?key=${apiKey}`;

  const res = await fetch(url, {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify(body)
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const msg = err?.error?.message || `HTTP ${res.status}`;
    throw new Error(msg);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Empty response from Gemini.");
  return text;
}

// ── Markdown → HTML (light) ───────────────
function mdToHtml(text) {
  return text
    // code blocks
    .replace(/```[\w]*\n?([\s\S]*?)```/g, "<pre><code>$1</code></pre>")
    // headers
    .replace(/^### (.+)$/gm, "<h3>$1</h3>")
    .replace(/^## (.+)$/gm,  "<h3>$1</h3>")
    .replace(/^# (.+)$/gm,   "<h3>$1</h3>")
    // bold / italic
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g,    "<em>$1</em>")
    // bullet lists
    .replace(/^\s*[-*] (.+)$/gm, "<li>$1</li>")
    .replace(/(<li>.*<\/li>\n?)+/g, "<ul>$&</ul>")
    // numbered lists
    .replace(/^\d+\. (.+)$/gm, "<li>$1</li>")
    // horizontal rule
    .replace(/^---$/gm, "<hr>")
    // paragraphs (double newline)
    .replace(/\n\n+/g, "</p><p>")
    // single newlines
    .replace(/\n/g, "<br>")
    // wrap in <p>
    .replace(/^(?!<[hup]|<li|<pre|<hr)(.+)/, "<p>$1")
    + (text.endsWith("\n") ? "" : "");
}

// ── Chat ──────────────────────────────────
const SYSTEM_PROMPT = `You are NutriWise, a friendly, knowledgeable AI nutrition agent.
You specialize in:
- Nutritional information (calories, macros, vitamins, minerals)
- Healthy meal planning and diet advice
- Food comparisons and substitutions
- Weight management and fitness nutrition
- Special diets (keto, vegan, mediterranean, etc.)
- Understanding food labels and ingredients

Always provide accurate, evidence-based nutritional information.
Use clear formatting with bullet points, bold key values, and structured sections.
When giving calorie or macro data, present them in a readable format.
Keep responses practical, helpful, and encouraging.
If asked about medical conditions, recommend consulting a healthcare professional.`;

function appendMessage(role, html) {
  const wrap = document.createElement("div");
  wrap.className = `message ${role === "user" ? "user-message" : "bot-message"}`;

  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.textContent = role === "user" ? "👤" : "🥦";

  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.innerHTML = html;

  wrap.appendChild(avatar);
  wrap.appendChild(bubble);
  chatWindow.appendChild(wrap);
  chatWindow.scrollTop = chatWindow.scrollHeight;
}

async function sendChat(userText) {
  if (!userText.trim()) return;

  appendMessage("user", `<p>${userText.replace(/</g,"&lt;")}</p>`);
  chatHistory.push({ role: "user", parts: [{ text: userText }] });

  chatInput.value = "";
  chatInput.style.height = "auto";
  sendBtn.disabled = true;
  loadingOverlay.classList.remove("hidden");

  try {
    const reply = await callGemini(chatHistory, SYSTEM_PROMPT);
    chatHistory.push({ role: "model", parts: [{ text: reply }] });
    appendMessage("model", mdToHtml(reply));
  } catch (e) {
    appendMessage("model", `<p class="error-msg">⚠️ ${e.message}</p>`);
  } finally {
    sendBtn.disabled = false;
    loadingOverlay.classList.add("hidden");
  }
}

sendBtn.addEventListener("click", () => sendChat(chatInput.value.trim()));

chatInput.addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendChat(chatInput.value.trim());
  }
});

// Auto-grow textarea
chatInput.addEventListener("input", () => {
  chatInput.style.height = "auto";
  chatInput.style.height = Math.min(chatInput.scrollHeight, 120) + "px";
});

// Quick chips
document.querySelectorAll(".chip").forEach(chip => {
  chip.addEventListener("click", () => {
    sendChat(chip.dataset.msg);
    // Switch to chat tab if not already there
    document.querySelector('[data-tab="chat"]').click();
  });
});

// ── Food Analyzer ─────────────────────────
analyzeBtn.addEventListener("click", async () => {
  const food = foodInput.value.trim();
  if (!food) { foodInput.focus(); return; }

  analyzeBtn.disabled = true;
  loadingOverlay.classList.remove("hidden");
  analyzeResult.classList.add("hidden");

  const prompt = `Analyze the nutritional content of: "${food}"

Provide a detailed breakdown including:
1. **Estimated Calories** (total)
2. **Macronutrients** – Protein, Carbohydrates (total & fiber & sugars), Fat (total & saturated)
3. **Key Micronutrients** – vitamins and minerals present
4. **Health Highlights** – 3-5 notable nutritional benefits or concerns
5. **Healthiness Rating** – score out of 10 with brief reasoning
6. **Suggested Improvements** – optional tweaks to make it healthier

Present macro data in a clear table format if possible. Be specific with gram amounts.`;

  try {
    const reply = await callGemini([{ role: "user", parts: [{ text: prompt }] }], SYSTEM_PROMPT);
    analyzeResult.innerHTML = `<h2>🔍 Nutritional Analysis: ${food.substring(0,50)}</h2>` + mdToHtml(reply);
    analyzeResult.classList.remove("hidden");
  } catch (e) {
    analyzeResult.innerHTML = `<p class="error-msg">⚠️ ${e.message}</p>`;
    analyzeResult.classList.remove("hidden");
  } finally {
    analyzeBtn.disabled = false;
    loadingOverlay.classList.add("hidden");
    analyzeResult.scrollIntoView({ behavior: "smooth" });
  }
});

foodInput.addEventListener("keydown", e => {
  if (e.key === "Enter") analyzeBtn.click();
});

// ── Meal Planner ──────────────────────────
planBtn.addEventListener("click", async () => {
  const calories  = calorieGoal.value || "2000";
  const diet      = dietType.value;
  const days      = planDays.value;
  const restrict  = allergies.value.trim();

  planBtn.disabled = true;
  loadingOverlay.classList.remove("hidden");
  planResult.classList.add("hidden");

  const prompt = `Create a ${days}-day ${diet} meal plan with the following requirements:
- Daily calorie target: ${calories} kcal
- Diet type: ${diet}
${restrict ? `- Allergies/restrictions: ${restrict}` : "- No specific restrictions"}

For each day provide:
• Breakfast, Lunch, Dinner, and 1-2 Snacks
• Approximate calories per meal
• A brief note on nutritional benefits

End with a simple grocery shopping list grouped by category (produce, protein, grains, dairy/alternatives, pantry).
Format clearly with day headers and meal sections.`;

  try {
    const reply = await callGemini([{ role: "user", parts: [{ text: prompt }] }], SYSTEM_PROMPT);
    planResult.innerHTML = `<h2>📋 ${days}-Day ${diet.charAt(0).toUpperCase()+diet.slice(1)} Meal Plan (${calories} kcal)</h2>` + mdToHtml(reply);
    planResult.classList.remove("hidden");
  } catch (e) {
    planResult.innerHTML = `<p class="error-msg">⚠️ ${e.message}</p>`;
    planResult.classList.remove("hidden");
  } finally {
    planBtn.disabled = false;
    loadingOverlay.classList.add("hidden");
    planResult.scrollIntoView({ behavior: "smooth" });
  }
});

// ── Daily Tips ────────────────────────────
document.querySelectorAll(".tip-card").forEach(card => {
  card.addEventListener("click", async () => {
    const topic = card.dataset.topic;

    document.querySelectorAll(".tip-card").forEach(c => c.style.outline = "none");
    card.style.outline = "2px solid var(--green)";

    loadingOverlay.classList.remove("hidden");
    tipsResult.classList.add("hidden");

    const prompt = `Give me 8 practical, actionable nutrition tips for ${topic}.

For each tip:
- Use a clear, compelling title
- Explain the science or reasoning briefly
- Give a concrete, actionable example (specific foods, amounts, or habits)

Make the tips evidence-based, motivating, and easy to follow. Format with numbered list and bold tip titles.`;

    try {
      const reply = await callGemini([{ role: "user", parts: [{ text: prompt }] }], SYSTEM_PROMPT);
      tipsResult.innerHTML = `<h2>${card.querySelector(".tip-icon").textContent} ${topic.charAt(0).toUpperCase()+topic.slice(1)} Tips</h2>` + mdToHtml(reply);
      tipsResult.classList.remove("hidden");
    } catch (e) {
      tipsResult.innerHTML = `<p class="error-msg">⚠️ ${e.message}</p>`;
      tipsResult.classList.remove("hidden");
    } finally {
      loadingOverlay.classList.add("hidden");
      tipsResult.scrollIntoView({ behavior: "smooth" });
    }
  });
});
