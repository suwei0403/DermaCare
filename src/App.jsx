import React, { useState, useEffect, useRef, createContext, useContext } from 'react';
import { initializeApp, getApps } from 'firebase/app';
import { getAnalytics } from 'firebase/analytics';
import { 
  getAuth, signInAnonymously, onAuthStateChanged, signInWithCustomToken
} from 'firebase/auth';
import { 
  getFirestore, collection, doc, setDoc, getDoc, getDocs, addDoc, updateDoc, deleteDoc, query 
} from 'firebase/firestore';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, LineChart, Line, CartesianGrid, ReferenceLine, Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis } from 'recharts';
import { Camera, Upload, AlertCircle, CheckCircle, ChevronLeft, MapPin, Calendar, MessageCircle, Gamepad2, Settings, Image as ImageIcon, ScanLine, Share2, Barcode, User, Activity, AlertTriangle, ShieldCheck, Search, Eye, EyeOff, Home, Pencil, Trash2, Check, X, Mail, MailOpen, Bell, CheckCheck, Clock, Sun, Moon, FileText, Printer, CreditCard, Phone, HeartPulse, Pill, Volume2, VolumeX, Download, Utensils, Sparkles, Plus, Navigation, Gift, Trophy, Star, Play, RotateCcw, BookOpen, Wind, Droplets, Thermometer, Wifi, Power, TrendingUp, TrendingDown, ClipboardList } from 'lucide-react';

const firebaseConfig = {
  apiKey: "AIzaSyCT1XWgHvmaXc95FJLevDlHnK0Lu4s5tUU",
  authDomain: "dermacare-55a4d.firebaseapp.com",
  projectId: "dermacare-55a4d",
  storageBucket: "dermacare-55a4d.firebasestorage.app",
  messagingSenderId: "311019798949",
  appId: "1:311019798949:web:4f6efb9396f80fd692a84c",
  measurementId: "G-H94RTVTK7Y"
};

// 🔴 ⚠️⚠️⚠️ API 金鑰設定區 ⚠️⚠️⚠️ 🔴
// 請將您的 Gemini API Key 貼在下方的引號中！
const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY || "";

// 🛡️ 防重複初始化機制
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];

let analytics;
if (typeof window !== 'undefined') {
  try { analytics = getAnalytics(app); } catch (e) { console.warn("Analytics 初始化失敗或被瀏覽器阻擋:", e); }
}
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'dermacare';

// 安全清理 JSON 函式
const cleanJSON = (text) => {
  const marker = String.fromCharCode(96, 96, 96);
  return text.replace(new RegExp(marker + "json", "g"), "").replace(new RegExp(marker, "g"), "").trim();
};

// 📍 備援預設座標（僅在裝置 GPS 與網路定位皆失效時使用；目前設為高雄市，可依需求修改）
const FALLBACK_COORDS = { lat: 22.6273, lon: 120.3014 };

// 🛰️ 三層智慧定位：1. 裝置真實 GPS ➔ 2. 網路 IP 定位 ➔ 3. 預設備援座標
const getSmartLocation = async (useGps = true) => {
  if (useGps && typeof navigator !== 'undefined' && navigator.geolocation) {
    try {
      const pos = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 5000,
          maximumAge: 60000
        });
      });
      return { lat: pos.coords.latitude, lon: pos.coords.longitude, source: 'gps' };
    } catch (e) {
      console.warn('裝置 GPS 未授權或逾時，改用網路定位...');
    }
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch('https://get.geojs.io/v1/ip/geo.json', { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      const lat = parseFloat(data.latitude);
      const lon = parseFloat(data.longitude);
      if (!Number.isNaN(lat) && !Number.isNaN(lon)) {
        return { lat, lon, source: 'ip' };
      }
    }
  } catch (e) {
    console.warn('網路定位失敗，切換至備援座標');
  }

  return { ...FALLBACK_COORDS, source: 'fallback' };
};

const callGemini = async (prompt, systemInstruction = "You are a helpful AI assistant.") => {
  if (!GEMINI_API_KEY || GEMINI_API_KEY.trim() === '') throw new Error("🚨 請先在程式碼第 23 行填寫您的 Gemini API 金鑰！");
  const cleanKey = GEMINI_API_KEY.trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${cleanKey}`;
  const payload = { contents: [{ parts: [{ text: prompt }] }], systemInstruction: { parts: [{ text: systemInstruction }] } };
  
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Google API 拒絕連線');
      if (data.candidates && data.candidates[0].content) return data.candidates[0].content.parts[0].text;
      throw new Error("API Format Error");
    } catch (e) {
      if (i === 2 || e.message.includes('金鑰')) throw e;
      await new Promise(r => setTimeout(r, 1000 * Math.pow(2, i)));
    }
  }
  return "Error generating content.";
};

const callGeminiImage = async (prompt, base64Image) => {
  if (!GEMINI_API_KEY || GEMINI_API_KEY.trim() === '') throw new Error("🚨 請先在程式碼第 23 行填寫您的 Gemini API 金鑰！");
  const cleanKey = GEMINI_API_KEY.trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${cleanKey}`;
  const payload = { contents: [{ role: "user", parts: [{ text: prompt }, { inlineData: { mimeType: "image/jpeg", data: base64Image } }] }] };
  
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Google API 拒絕連線');
      if (data.candidates && data.candidates[0].content) return data.candidates[0].content.parts[0].text;
      throw new Error("API Format Error");
    } catch (e) {
      if (i === 2 || e.message.includes('金鑰')) throw e;
      await new Promise(r => setTimeout(r, 1000 * Math.pow(2, i)));
    }
  }
  return "Error analyzing image.";
};

/* 🌟 終極生圖：首選 Imagen 3.0，失敗則自動退回 Pollinations (絕對無字排版) */
const callImageGeneration = async (ingredients) => {
  const prompt = `Knolling photography of fresh raw ingredients: ${ingredients}. Placed naturally and completely separated on a clean rustic wooden cutting board. Top-down view, professional food photography, appetizing, highly detailed, 4k resolution, clean background. ABSOLUTELY NO TEXT, NO LETTERS, NO WORDS, NO WATERMARK.`;
  
  const getFallbackImage = () => {
    const fallbackPrompt = prompt + ` Random seed: ${Math.floor(Math.random() * 1000000)}`;
    return `https://image.pollinations.ai/prompt/${encodeURIComponent(fallbackPrompt)}?width=800&height=800&nologo=true`;
  };

  if (!GEMINI_API_KEY || GEMINI_API_KEY.trim() === '') return getFallbackImage();

  try {
    const cleanKey = GEMINI_API_KEY.trim();
    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-001:predict?key=${cleanKey}`;
    const payload = { instances: [{ prompt: prompt }], parameters: { sampleCount: 1 } };
    
    const res = await fetch(apiUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    if (!res.ok) throw new Error("Imagen not available");
    
    const data = await res.json();
    if (data.predictions && data.predictions.length > 0 && data.predictions[0].bytesBase64Encoded) {
      return `data:image/png;base64,${data.predictions[0].bytesBase64Encoded}`;
    }
  } catch (e) {
    console.warn("Imagen API 失敗，啟動無字備用引擎...");
  }
  return getFallbackImage();
};

const DEFAULT_AVATAR = "data:image/svg+xml;charset=UTF-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Ccircle cx='50' cy='50' r='50' fill='%23e2e8f0'/%3E%3Ccircle cx='50' cy='36' r='17' fill='%23ffffff'/%3E%3Cpath d='M50 58c-18 0-32 10-36 24 9 11 22 18 36 18s27-7 36-18c-4-14-18-24-36-24z' fill='%23ffffff'/%3E%3C/svg%3E";

const BADGE_INFO = [
  { id: 'first_shield', icon: '🛡️', expReq: 0, labelKey: 'badge_first_shield' },
  { id: 'survivor', icon: '🏃', expReq: 30, labelKey: 'badge_survivor' },
  { id: 'ai_eye', icon: '👁️', expReq: 100, labelKey: 'badge_ai_eye' },
  { id: 'log_master', icon: '📝', expReq: 250, labelKey: 'badge_log_master' },
];

const THEMES = {
  teal: { name: 'theme_teal', bg: 'bg-teal-600', hover: 'hover:bg-teal-700', darkBg: 'bg-teal-700', hoverBg: 'hover:bg-teal-500', text: 'text-teal-600', textDark: 'text-teal-800', textLight: 'text-teal-500', border: 'border-teal-600', borderLight: 'border-teal-300', borderMedium: 'border-teal-500', borderSoft: 'border-teal-100', ring: 'focus:ring-teal-500', focusBorder: 'focus:border-teal-500', mainBg: 'bg-teal-500', lightBg: 'bg-teal-50', disabledBg: 'disabled:bg-teal-400' },
  blue: { name: 'theme_blue', bg: 'bg-blue-600', hover: 'hover:bg-blue-700', darkBg: 'bg-blue-700', hoverBg: 'hover:bg-blue-500', text: 'text-blue-600', textDark: 'text-blue-800', textLight: 'text-blue-500', border: 'border-blue-600', borderLight: 'border-blue-300', borderMedium: 'border-blue-500', borderSoft: 'border-blue-100', ring: 'focus:ring-blue-500', focusBorder: 'focus:border-blue-500', mainBg: 'bg-blue-500', lightBg: 'bg-blue-50', disabledBg: 'disabled:bg-blue-400' },
  rose: { name: 'theme_rose', bg: 'bg-rose-600', hover: 'hover:bg-rose-700', darkBg: 'bg-rose-700', hoverBg: 'hover:bg-rose-500', text: 'text-rose-600', textDark: 'text-rose-800', textLight: 'text-rose-500', border: 'border-rose-600', borderLight: 'border-rose-300', borderMedium: 'border-rose-500', borderSoft: 'border-rose-100', ring: 'focus:ring-rose-500', focusBorder: 'focus:border-rose-500', mainBg: 'bg-rose-500', lightBg: 'bg-rose-50', disabledBg: 'disabled:bg-rose-400' },
  purple: { name: 'theme_purple', bg: 'bg-purple-600', hover: 'hover:bg-purple-700', darkBg: 'bg-purple-700', hoverBg: 'hover:bg-purple-500', text: 'text-purple-600', textDark: 'text-purple-800', textLight: 'text-purple-500', border: 'border-purple-600', borderLight: 'border-purple-300', borderMedium: 'border-purple-500', borderSoft: 'border-purple-100', ring: 'focus:ring-purple-500', focusBorder: 'focus:border-purple-500', mainBg: 'bg-purple-500', lightBg: 'bg-purple-50', disabledBg: 'disabled:bg-purple-400' },
  amber: { name: 'theme_amber', bg: 'bg-amber-600', hover: 'hover:bg-amber-700', darkBg: 'bg-amber-700', hoverBg: 'hover:bg-amber-500', text: 'text-amber-600', textDark: 'text-amber-800', textLight: 'text-amber-500', border: 'border-amber-600', borderLight: 'border-amber-300', borderMedium: 'border-amber-500', borderSoft: 'border-amber-100', ring: 'focus:ring-amber-500', focusBorder: 'focus:border-amber-500', mainBg: 'bg-amber-500', lightBg: 'bg-amber-50', disabledBg: 'disabled:bg-amber-400' },
};

/* IEYI 版：已停用英文介面阿拉伯文副標 */
const arSubtitles = {};

/* 🌍 9 國語言商業健康 App 專業字典檔 */
const i18n = {
  'en-US': {
    appTitle: 'DermaCare: An AI-Powered Comprehensive Skin & Allergen Care System', login: 'Login', register: 'Register', username: 'Health ID (DermaCare ID)', password: 'Password', submit: 'Submit', cancel: 'Cancel', logout: 'Logout', back: 'Back', language: 'Language',
    nav_home: 'Home', sos_action: 'Activate SOS', care_score: 'Safety Index',
    sos_confirm_title: 'Confirm Emergency SOS?', sos_confirm_desc: 'This will play a voice alert and send your GPS location along with your allergen profile to LINE.', sos_confirm_btn: 'Trigger SOS',
    dashboardSubtitle: 'Personal allergen protection active', themeSelect: 'App Theme Color', theme_teal: 'Teal', theme_blue: 'Ocean Blue', theme_rose: 'Rose Pink', theme_purple: 'Lavender', theme_amber: 'Sunset Amber',
    regTitle: 'Create Health & Allergy Profile', allergies: 'Known Allergies', airAllergy: 'Air Allergens', foodAllergy: 'Food Allergens', cosmeticAllergy: 'Cosmetic Allergens', none: 'None', custom: 'Custom', dob: 'Date of Birth', location: 'Living Area', race: 'Ethnicity / Region', chronic: 'Chronic Conditions', atopicDermatitis: 'Atopic Dermatitis', avatarHint: 'Tap camera to update profile photo',
    dust: 'Dust Mites', pollen: 'Pollen', mold: 'Mold', pet: 'Pet Dander', peanut: 'Peanut', milk: 'Milk', egg: 'Egg', seafood: 'Seafood', fragrance: 'Fragrance', preservative: 'Preservatives', alcohol: 'Alcohol',
    menu_f2: 'AI Image Scan', menu_f3: 'Game Center', menu_f4: 'Allergy Log', menu_f5: 'Home Dust Mite Care', menu_f6: 'GPS Alert', menu_f7: 'Emergency Aid', menu_profile: 'Profile & Settings', menu_f8: 'DermaCare AI Advisor',
    f2_title: 'AI Image Allergen Recognition', f2_desc: 'Capture menus, ingredient labels, or cosmetics in any language for instant AI allergen screening.', takePhoto: 'Take Photo', uploadPhoto: 'Upload Photo', openCamera: 'Open Camera', captureBtn: 'Capture', reselectBtn: 'Retake', analyzing: 'AI Analyzing...',
    f3_title: 'Allergy Survival Game', f3_desc: 'Challenge yourself to rapidly identify safe and dangerous daily items before time runs out!', startQuiz: 'Start Game', startQuizQA: 'Start Quiz', generatingQuiz: 'AI preparing personalized game...', quizScore: 'Your Score', btn_safe: '⭕ Safe', btn_danger: '🚨 Danger', game_over: 'Game Over', combo: 'Combo', score: 'Score', play_again: 'Play Again', review_mistakes: 'Review Mistakes', timeout: 'Timed Out',
    f4_title: 'Allergy Log & Trend Analysis', addLog: 'Add Record', logItem: 'Exposure Item (Food / Cosmetic / Env)', logSymptoms: 'Observed Symptoms', analyzeLog: 'AI Clinical Trend Report',
    f5_title: 'Smart Home & Dust Mite Care', f5_envTitle: 'Indoor Temp & Humidity Monitor', temp: 'Temperature', humidity: 'Humidity', warningMite: '⚠️ High dust mite risk at current temperature and humidity. Dehumidification recommended.', warningDry: '⚠️ Low humidity detected. Increased risk of skin dryness or eczema flare-ups.', warningMold: '⚠️ Excess humidity detected. High risk of mold and dust mite growth.', envSafe: '✅ Indoor temperature and humidity are within optimal range.', f5_cleanTitle: 'Preventive Care Schedule', pillow: 'Pillows / Sheets', duvet: 'Duvet Cover', pad: 'Mattress Protector', cleanedToday: 'Log Cleaning Today',
    f6_title: 'GPS Local Allergy Alert', getLocation: 'Locate', f6_desc: 'Analyze real-time local weather and air quality to forecast personalized allergy risks.',
    f7_title: 'Emergency Aid & Nearby Clinics', f7_desc: 'Enter your exposure and current symptoms for immediate first-aid guidance and nearby clinics.', f7_item_label: 'Suspected Exposure Item', f7_symptoms_label: 'Current Symptoms', f7_get_advice: 'Get First-Aid Guidance', f7_map_title: 'Nearby Hospitals & Clinics',
    f7_gen_doc_msg: 'Generate Multilingual Doctor Card (Auto-Locate)', f7_doc_card_title: 'Multilingual Medical Translation Card', f7_play_audio: '🔊 Play Audio for Doctor', f7_stop_audio: '⏹️ Stop Audio',
    errRequired: 'Please fill in all required fields.', errLoginFailed: 'Invalid ID or password.', saveSuccess: 'Saved successfully!', sysConnecting: 'Connecting...', usernameTaken: 'This ID is already registered', errRequiredField: 'This field is required', locPlaceholder: 'e.g. Taipei, humid climate',
    lineApiBtn: 'Alert Sync', lineModalTitle: 'Alert Sync Settings (LINE)', lineApiUrlLabel: 'Webhook / API Endpoint URL', lineBotLinkLabel: 'LINE Bot / Family Group Invite Link', saveClose: 'Save & Close', close: 'Close',
    game_hub_title: 'Game & Challenge Center', game_survival_title: 'Allergy Survival Game', game_survival_desc: 'Beat the clock to spot safe vs. dangerous daily items', game_quiz_title: 'Allergy Knowledge Quiz', game_quiz_desc: 'Test your personalized allergy safety & first-aid knowledge', back_to_hub: 'Back to Game Center', new_badge_msg: 'Milestone Unlocked',
    ai_greeting: 'Hello! I am your DermaCare AI Skin & Allergy Copilot. Ask me anything about ingredient safety, atopic dermatitis care, or daily prevention.', align_barcode: 'Align the barcode within the frame', btn_query: 'Search', drawing: 'Generating visual breakdown...', badge_first_shield: 'Protection Active', badge_survivor: 'Drill Certified', badge_ai_eye: 'Scan Specialist', badge_log_master: 'Tracking Pro', btn_sos: 'Emergency SOS',
    toast_login_success: 'Signed in successfully!', toast_save_failed: 'Save failed: ', toast_mic_unsupported: 'Speech recognition is not supported on this browser', toast_mic_error: 'Voice input error', toast_sos_triggered: 'Emergency SOS activated. Broadcasting voice alert and sending location!', toast_game_gen_failed: 'Failed to prepare scenarios. Please retry.', toast_camera_error: 'Camera access failed.', toast_img_gen_failed: 'Visual breakdown unavailable, switched to risk radar.', toast_quiz_gen_failed: 'Failed to prepare assessment. Please retry.', toast_log_added: 'Record added!', toast_clean_recorded: 'Care cycle logged!', toast_doc_gen_failed: 'Failed to generate medical card.', toast_hosp_fallback: 'Switched to backup medical directory.', toast_line_sent: 'Alert synced via API!',
    suspectedLabel: 'Suspected / Unconfirmed Allergens', suspectedPlaceholder: 'e.g., Suspected kiwi sensitivity', quiz_exp: 'Clinical Note:', camera_aim: 'Aim camera at label', camera_passport: 'Scan Label / Menu', camera_barcode: 'Scan Barcode', btn_back_scan: '← Scan Again',
    game_chat_desc: '24/7 Personalized Allergy Copilot', scan_barcode: 'Scan Barcode', start_analysis: 'Start Screening', generate_breakdown: 'Generate Visual Ingredient Breakdown', breakdown_title: 'Visual Ingredient Analysis', send_to_line: 'Sync Report to LINE', mic_lang_label: 'Voice Language:', mic_lang_default: '(Follow UI)', chat_placeholder: 'Ask your allergy question...', ai_detective_name: 'DermaCare AI Copilot', download_word: 'Export Report',
    warning_result: 'Alert! Potential Allergen Detected', safe_result: 'Cleared — No Matched Allergens',
    f4_history: 'Record History', f4_chart_title: 'Trigger Frequency Chart', f4_generate: 'Generate AI Report', f4_click_analyze: 'Tap above to generate your trend report', f4_analyzing: 'Analyzing...', f4_no_data: 'No records yet',
    f5_calendar_title: 'Dust Mite Cleaning Calendar', f5_days_left: '', f5_days: ' days remaining', f5_overdue: 'Overdue — Cleaning Recommended', f5_chart_title: 'Cleaning Cycle Trend (Target: ', f5_chart_title_end: ' days)', f5_target: 'Target Cycle', f5_need_more_data: 'Add more records to display trend', f5_no_clean_record: 'No care records yet', f5_no_record: 'No records yet',
    f6_map_title: 'GPS Location & Risk Map', f6_click_locate: 'Locate & Assess', humid: 'Humidity', aqi: 'AQI',
    f7_assessment: 'Emergency Triage & Guidance', f7_input_hint: 'Enter exposure and symptoms above for immediate guidance', f7_locate_hospitals: 'Find Nearby Clinics', f7_searching: 'Searching...', f7_click_locate_hospitals: 'Tap above to locate nearby hospitals', f7_map_hint: 'For reference only. In life-threatening emergencies, call local emergency services immediately.',
    ai_passport: 'AI Allergy Passport', take_photo: 'Camera Scan', upload_photo: 'Upload Image', barcode_input_placeholder: 'Enter barcode or product name', barcode_search: 'Search', barcode_query: 'Global Product & Barcode Lookup',
    take_barcode_photo: 'Scan Product Barcode', scanning_barcode: 'Reading barcode & querying global DB...', or_manual_input: 'Or search manually by product name', fallback_radar_title: 'AI Risk Analysis Radar',
    unknown_allergen: 'Unidentified', perfect_clear: '🎉 100% Accuracy Achieved!', btn_send: 'Send', translating_gps: 'Locating & translating medical card...', drawing_image: 'Generating ingredient layout...', send_line: 'Sync Report to LINE'
  },
  'zh-TW': {
    appTitle: '異起舒膚｜DermaCare：全方位過敏與肌膚智慧照護系統', login: '登入帳號', register: '註冊帳號', username: '健康帳號 (異起舒膚 ID)', password: '密碼', submit: '送出', cancel: '取消', logout: '登出', back: '返回', language: 'Language',
    nav_home: '主頁', sos_action: '立即求救', care_score: '防護指數',
    sos_confirm_title: '確認啟動緊急求救 (SOS)？', sos_confirm_desc: '確認後將立即播放英文語音求救廣播，並將您的定位與過敏原資訊傳送至 LINE。', sos_confirm_btn: '確認啟動 SOS',
    dashboardSubtitle: '個人過敏防護監測中', themeSelect: '應用程式主題色', theme_teal: '青檸綠', theme_blue: '海洋藍', theme_rose: '玫瑰粉', theme_purple: '薰衣草紫', theme_amber: '日落橘',
    regTitle: '建立個人過敏健康檔案', allergies: '已知過敏原', airAllergy: '空氣過敏原', foodAllergy: '食物過敏原', cosmeticAllergy: '化妝品過敏原', none: '無', custom: '自行輸入', dob: '出生年月日', location: '居住地區與生活環境', race: '族群 / 地區', chronic: '慢性病史', atopicDermatitis: '異位性皮膚炎病史', avatarHint: '點擊相機圖示更換大頭貼',
    dust: '塵蟎', pollen: '花粉', mold: '黴菌', pet: '寵物皮屑', peanut: '花生', milk: '牛奶', egg: '雞蛋', seafood: '海鮮', fragrance: '香料', preservative: '防腐劑', alcohol: '酒精',
    menu_f2: 'AI 影像辨識', menu_f3: '遊戲中心', menu_f4: '過敏日誌', menu_f5: '居家防蟎', menu_f6: 'GPS 預警', menu_f7: '緊急處置', menu_profile: '個人檔案與設定', menu_f8: '異起舒膚 AI 顧問',
    f2_title: 'AI 影像過敏原辨識', f2_desc: '拍攝各國餐廳菜單、食品成分表或化妝品標示，AI 自動辨識語言並進行過敏原風險快篩。', takePhoto: '拍照快篩', uploadPhoto: '上傳照片', openCamera: '開啟相機', captureBtn: '拍攝', reselectBtn: '重選 / 重拍', analyzing: 'AI 正在分析成分...',
    f3_title: '過敏原生存戰', f3_desc: '透過日常飲食、美妝與環境限時挑戰，訓練快速辨識潛在過敏原的即時反應力！', startQuiz: '開始挑戰', startQuizQA: '開始問答', generatingQuiz: 'AI 正在依您的健康檔案生成專屬題目...', quizScore: '本次得分', btn_safe: '⭕ 安全', btn_danger: '🚨 危險', game_over: '遊戲結束', combo: '連擊', score: '分數', play_again: '再玩一次', review_mistakes: '錯題回顧', timeout: '逾時未答',
    f4_title: '過敏日誌與趨勢分析', addLog: '新增追蹤紀錄', logItem: '接觸項目 (飲食 / 美妝 / 環境)', logSymptoms: '症狀描述', analyzeLog: 'AI 趨勢分析報告',
    f5_title: '智慧環境與防蟎', f5_envTitle: '室內溫濕度環境監測', temp: '溫度', humidity: '濕度', warningMite: '⚠️ 提醒：目前溫濕度有利於塵蟎繁殖，建議開啟除濕設備。', warningDry: '⚠️ 提醒：環境濕度偏低，可能誘發皮膚乾癢或異位性皮膚炎不適。', warningMold: '⚠️ 提醒：環境濕度過高，黴菌與塵蟎滋生風險顯著上升。', envSafe: '✅ 目前室內溫濕度處於理想防敏區間。', f5_cleanTitle: '防蟎清潔排程', pillow: '枕套 / 床包', duvet: '被套', pad: '保潔墊', cleanedToday: '記錄今日已清潔',
    f6_title: 'GPS 當地過敏預警', getLocation: '定位分析', f6_desc: '即時結合所在地的氣象與空氣品質指標，評估個人化過敏風險。',
    f7_title: '緊急處置與就醫支援', f7_desc: '輸入接觸物品與當下症狀，即時取得初步處置建議、多語就醫卡與附近醫療院所導航。', f7_item_label: '疑似接觸或食用項目', f7_symptoms_label: '目前身體症狀', f7_get_advice: '取得緊急處置建議', f7_map_title: '附近醫院與診所',
    f7_gen_doc_msg: '生成多語就醫溝通卡 (自動定位翻譯)', f7_doc_card_title: '跨國就醫語音翻譯卡', f7_play_audio: '🔊 播放給醫師聽', f7_stop_audio: '⏹️ 停止播放',
    errRequired: '請填寫所有必填欄位', errLoginFailed: '帳號或密碼錯誤', saveSuccess: '已儲存變更！', sysConnecting: '系統連線中...', usernameTaken: '此帳號已被註冊', errRequiredField: '此為必填欄位', locPlaceholder: '例如：高雄、潮濕氣候區',
    lineApiBtn: '警報通知串接', lineModalTitle: '警報通知串接設定 (LINE)', lineApiUrlLabel: '通知 API 網址 (Webhook / GAS)', lineBotLinkLabel: 'LINE Bot / 家人群組邀請連結', saveClose: '儲存並關閉', close: '關閉',
    game_hub_title: '遊戲與挑戰中心', game_survival_title: '過敏原生存戰', game_survival_desc: '限時挑戰！快速分辨生活中的安全與危險物品', game_quiz_title: '防敏知識問答', game_quiz_desc: '測驗個人化防敏知識與急救處置觀念', back_to_hub: '返回遊戲中心', new_badge_msg: '達成新防護里程碑',
    ai_greeting: '您好！我是 異起舒膚｜DermaCare AI 專屬照護顧問，任何關於成分判讀、過敏原防護或異位性皮膚炎日常照護的問題，都可以隨時向我諮詢。', align_barcode: '請將條碼對準掃描框內', btn_query: '查詢', drawing: '正在生成視覺化成分圖...', badge_first_shield: '基礎防護啟用', badge_survivor: '風險演練認證', badge_ai_eye: '成分快篩專家', badge_log_master: '長期追蹤認證', btn_sos: 'SOS 緊急求救',
    toast_login_success: '登入成功！', toast_save_failed: '儲存失敗: ', toast_mic_unsupported: '此瀏覽器不支援語音輸入', toast_mic_error: '語音辨識發生錯誤', toast_sos_triggered: '已啟動緊急求救，正在播放語音廣播並傳送定位！', toast_game_gen_failed: '建置演練情境失敗，請重試', toast_camera_error: '相機存取失敗，請確認權限或改用上傳照片', toast_img_gen_failed: '視覺成分圖生成逾時，已切換至風險雷達圖。', toast_quiz_gen_failed: '建置評量失敗，請重試', toast_log_added: '已新增追蹤紀錄！', toast_clean_recorded: '已記錄本次防蟎清潔！', toast_doc_gen_failed: '無法生成就醫翻譯卡', toast_hosp_fallback: '網路受限，已切換至備援醫療院所清單', toast_line_sent: '報告已透過警報通知 API 傳送！',
    suspectedLabel: '疑似 / 待確認過敏原', suspectedPlaceholder: '例如：疑似對奇異果敏感', quiz_exp: '專業解析：', camera_aim: '請將鏡頭對準成分標示', camera_passport: '拍攝菜單 / 成分表', camera_barcode: '掃描條碼', btn_back_scan: '← 重新掃描',
    game_chat_desc: '24 小時個人化過敏防護諮詢', scan_barcode: '掃描條碼', start_analysis: '開始快篩', generate_breakdown: '生成視覺化成分分解圖', breakdown_title: '視覺化成分分析', send_to_line: '同步報告至 LINE', mic_lang_label: '語音輸入語系：', mic_lang_default: '(跟隨介面)', chat_placeholder: '輸入您想諮詢的過敏防護問題...', ai_detective_name: '異起舒膚｜DermaCare AI 照護顧問', download_word: '匯出報告',
    warning_result: '警示！檢出潛在風險成分', safe_result: '安全通過 — 未檢出您的過敏原',
    f4_history: '追蹤紀錄歷史', f4_chart_title: '觸發項目頻率統計', f4_generate: '產出 AI 分析報告', f4_click_analyze: '點擊上方按鈕產出個人趨勢報告', f4_analyzing: '分析中...', f4_no_data: '目前尚無追蹤資料',
    f5_calendar_title: '居家防蟎日曆', f5_days_left: '距離下次清潔尚餘 ', f5_days: ' 天', f5_overdue: '已逾建議週期，建議儘速清潔！', f5_chart_title: '清潔間隔趨勢 (建議週期：', f5_chart_title_end: ' 天)', f5_target: '建議週期', f5_need_more_data: '累積更多清潔紀錄即可顯示趨勢圖', f5_no_clean_record: '尚無清潔紀錄', f5_no_record: '尚無紀錄',
    f6_map_title: 'GPS 定位與環境地圖', f6_click_locate: '定位並評估', humid: '濕度', aqi: '空氣品質',
    f7_assessment: '緊急評估與處置建議', f7_input_hint: '請輸入上方資訊以即時取得緊急處置建議', f7_locate_hospitals: '搜尋鄰近院所', f7_searching: '搜尋中...', f7_click_locate_hospitals: '點擊上方按鈕定位鄰近醫院與診所', f7_map_hint: '地圖與建議僅供緊急參考，若出現呼吸困難等嚴重症狀請立即撥打當地緊急救護電話。',
    ai_passport: 'AI 跨國過敏護照', take_photo: '拍照快篩', upload_photo: '上傳照片', barcode_input_placeholder: '輸入國際條碼或產品名稱', barcode_search: '查詢', barcode_query: '全球產品庫與條碼查詢',
    take_barcode_photo: '開啟相機掃描條碼', scanning_barcode: '正在解析條碼並連線全球資料庫...', or_manual_input: '或手動輸入產品名稱快篩', fallback_radar_title: 'AI 成分風險雷達圖',
    unknown_allergen: '未識別項目', perfect_clear: '🎉 正確率 100%！防護判斷非常精準！', btn_send: '傳送', translating_gps: 'AI 正在定位並翻譯就醫溝通卡...', drawing_image: '正在繪製成分視覺圖...', send_line: '同步報告至 LINE'
  },
  'zh-CN': {
    appTitle: '异起舒肤｜DermaCare：全方位过敏与肌肤智慧照护系统', login: '登录账号', register: '注册账号', username: '健康账号 (异起舒肤 ID)', password: '密码', submit: '提交', cancel: '取消', logout: '退出', back: '返回', language: 'Language',
    nav_home: '主页', sos_action: '立即求救', care_score: '防护指数',
    sos_confirm_title: '确认启动紧急求救 (SOS)？', sos_confirm_desc: '确认后将立即播放语音求救广播，并将您的定位与过敏原资讯传送至 LINE。', sos_confirm_btn: '确认启动 SOS',
    dashboardSubtitle: '个人过敏防护监测中', themeSelect: '应用程序主题色', theme_teal: '青柠绿', theme_blue: '海洋蓝', theme_rose: '玫瑰粉', theme_purple: '薰衣草紫', theme_amber: '日落橘',
    regTitle: '建立个人过敏健康档案', allergies: '已知过敏原', airAllergy: '空气过敏原', foodAllergy: '食物过敏原', cosmeticAllergy: '化妆品过敏原', none: '无', custom: '自行输入', dob: '出生年月日', location: '居住地区与生活环境', race: '族群 / 地区', chronic: '慢性病史', atopicDermatitis: '特应性皮炎病史', avatarHint: '点击相机图标更换头像',
    dust: '尘螨', pollen: '花粉', mold: '霉菌', pet: '宠物皮屑', peanut: '花生', milk: '牛奶', egg: '鸡蛋', seafood: '海鲜', fragrance: '香料', preservative: '防腐剂', alcohol: '酒精',
    menu_f2: 'AI 影像识别', menu_f3: '游戏中心', menu_f4: '过敏日志', menu_f5: '居家防螨', menu_f6: 'GPS 预警', menu_f7: '紧急处置', menu_profile: '个人档案与设定', menu_f8: '异起舒肤 AI 顾问',
    f2_title: 'AI 影像过敏原识别', f2_desc: '拍摄各国菜单、食品成分表或化妆品标示，AI 自动识别语言并进行过敏原风险快筛。', takePhoto: '拍照快筛', uploadPhoto: '上传照片', openCamera: '开启相机', captureBtn: '拍摄', reselectBtn: '重选 / 重拍', analyzing: 'AI 正在分析成分...',
    f3_title: '过敏原生存战', f3_desc: '通过日常饮食、美妆与环境限时挑战，训练快速识别潜在过敏原的即时反应力！', startQuiz: '开始挑战', startQuizQA: '开始问答', generatingQuiz: 'AI 正在依您的健康档案生成专属题目...', quizScore: '本次得分', btn_safe: '⭕ 安全', btn_danger: '🚨 危险', game_over: '游戏结束', combo: '连击', score: '分数', play_again: '再玩一次', review_mistakes: '错题回顾', timeout: '超时未答',
    f4_title: '过敏日志与趋势分析', addLog: '新增追踪纪录', logItem: '接触项目 (饮食 / 美妆 / 环境)', logSymptoms: '症状描述', analyzeLog: 'AI 趋势分析报告',
    f5_title: '智慧环境与防螨', f5_envTitle: '室内温湿度环境监测', temp: '温度', humidity: '湿度', warningMite: '⚠️ 提醒：目前温湿度有利于尘螨繁殖，建议开启除湿设备。', warningDry: '⚠️ 提醒：环境湿度偏低，可能诱发皮肤干痒或特应性皮炎不适。', warningMold: '⚠️ 提醒：环境湿度过高，霉菌与尘螨滋生风险显著上升。', envSafe: '✅ 目前室内温湿度处于理想防敏区间。', f5_cleanTitle: '防螨清洁排程', pillow: '枕套 / 床包', duvet: '被套', pad: '保洁垫', cleanedToday: '记录今日已清洁',
    f6_title: 'GPS 当地过敏预警', getLocation: '定位分析', f6_desc: '即时结合所在地的气象与空气质量指标，评估个人化过敏风险。',
    f7_title: '紧急处置与就医支援', f7_desc: '输入接触物品与当下症状，即时取得初步处置建议、多语就医卡与附近医疗院所导航。', f7_item_label: '疑似接触或食用项目', f7_symptoms_label: '目前身体症状', f7_get_advice: '取得紧急处置建议', f7_map_title: '附近医院与诊所',
    f7_gen_doc_msg: '生成多语就医沟通卡 (自动定位翻译)', f7_doc_card_title: '跨国就医语音翻译卡', f7_play_audio: '🔊 播放给医生听', f7_stop_audio: '⏹️ 停止播放',
    errRequired: '请填写所有必填字段', errLoginFailed: '账号或密码错误', saveSuccess: '已保存变更！', sysConnecting: '系统连线中...', usernameTaken: '此账号已被注册', errRequiredField: '此为必填字段', locPlaceholder: '例如：北京、干燥气候区',
    lineApiBtn: '警报通知串接', lineModalTitle: '警报通知串接设定 (LINE)', lineApiUrlLabel: '通知 API 网址 (Webhook / GAS)', lineBotLinkLabel: 'LINE Bot / 家人群组邀请链接', saveClose: '保存并关闭', close: '关闭',
    game_hub_title: '游戏与挑战中心', game_survival_title: '过敏原生存战', game_survival_desc: '限时挑战！快速分辨生活中的安全与危险物品', game_quiz_title: '防敏知识问答', game_quiz_desc: '测验个人化防敏知识与急救处置观念', back_to_hub: '返回游戏中心', new_badge_msg: '达成新防护里程碑',
    ai_greeting: '您好！我是 异起舒肤｜DermaCare AI 专属照护顾问，任何关于成分判读、过敏原防护或特应性皮炎日常照护的问题，都可以随时向我咨询。', align_barcode: '请将条码对准扫描框内', btn_query: '查询', drawing: '正在生成视觉化成分图...', badge_first_shield: '基础防护启用', badge_survivor: '风险演练认证', badge_ai_eye: '成分快筛专家', badge_log_master: '长期追踪认证', btn_sos: 'SOS 紧急求救',
    toast_login_success: '登录成功！', toast_save_failed: '保存失败: ', toast_mic_unsupported: '此浏览器不支持语音输入', toast_mic_error: '语音识别发生错误', toast_sos_triggered: '已启动紧急求救，正在播放语音广播并传送定位！', toast_game_gen_failed: '建置演练情境失败，请重试', toast_camera_error: '相机访问失败，请确认权限或改用上传照片', toast_img_gen_failed: '视觉成分图生成超时，已切换至风险雷达图。', toast_quiz_gen_failed: '建置评量失败，请重试', toast_log_added: '已新增追踪纪录！', toast_clean_recorded: '已记录本次防螨清洁！', toast_doc_gen_failed: '无法生成就医翻译卡', toast_hosp_fallback: '网络受限，已切换至备援医疗院所清单', toast_line_sent: '报告已透过警报通知 API 传送！',
    suspectedLabel: '疑似 / 待确认过敏原', suspectedPlaceholder: '例如：疑似对猕猴桃敏感', quiz_exp: '专业解析：', camera_aim: '请将镜头对准成分标示', camera_passport: '拍摄菜单 / 成分表', camera_barcode: '扫描条码', btn_back_scan: '← 重新扫描',
    game_chat_desc: '24 小时个人化过敏防护咨询', scan_barcode: '扫描条码', start_analysis: '开始快筛', generate_breakdown: '生成视觉化成分分解图', breakdown_title: '视觉化成分分析', send_to_line: '同步报告至 LINE', mic_lang_label: '语音输入语系：', mic_lang_default: '(跟随介面)', chat_placeholder: '输入您想咨询的过敏防护问题...', ai_detective_name: '异起舒肤｜DermaCare AI 照护顾问', download_word: '导出报告',
    warning_result: '警示！检出潜在风险成分', safe_result: '安全通过 — 未检出您的过敏原',
    f4_history: '追踪纪录历史', f4_chart_title: '触发项目频率统计', f4_generate: '产出 AI 分析报告', f4_click_analyze: '点击上方按钮产出个人趋势报告', f4_analyzing: '分析中...', f4_no_data: '目前尚无追踪资料',
    f5_calendar_title: '居家防螨日历', f5_days_left: '距离下次清洁尚余 ', f5_days: ' 天', f5_overdue: '已逾建议周期，建议尽速清洁！', f5_chart_title: '清洁间隔趋势 (建议周期：', f5_chart_title_end: ' 天)', f5_target: '建议周期', f5_need_more_data: '累积更多清洁纪录即可显示趋势图', f5_no_clean_record: '尚无清洁纪录', f5_no_record: '尚无纪录',
    f6_map_title: 'GPS 定位与环境地图', f6_click_locate: '定位并评估', humid: '湿度', aqi: '空气质量',
    f7_assessment: '紧急评估与处置建议', f7_input_hint: '请输入上方资讯以即时取得紧急处置建议', f7_locate_hospitals: '搜索邻近院所', f7_searching: '搜索中...', f7_click_locate_hospitals: '点击上方按钮定位邻近医院与诊所', f7_map_hint: '地图与建议仅供紧急参考，若出现呼吸困难等严重症状请立即拨打当地紧急救护电话。',
    ai_passport: 'AI 跨国过敏护照', take_photo: '拍照快筛', upload_photo: '上传照片', barcode_input_placeholder: '输入国际条码或产品名称', barcode_search: '查询', barcode_query: '全球产品库与条码查询',
    take_barcode_photo: '开启相机扫描条码', scanning_barcode: '正在解析条码并连线全球数据库...', or_manual_input: '或手动输入产品名称快筛', fallback_radar_title: 'AI 成分风险雷达图',
    unknown_allergen: '未识别项目', perfect_clear: '🎉 正确率 100%！防护判断非常精准！', btn_send: '发送', translating_gps: 'AI 正在定位并翻译就医沟通卡...', drawing_image: '正在绘制成分视觉图...', send_line: '同步报告至 LINE'
  },
  'ja-JP': {
    appTitle: '異起舒膚｜DermaCare：全方位スキンケア・アレルゲンAIシステム', login: 'ログイン', register: '登録', username: 'ヘルスID', password: 'パスワード', submit: '送信', cancel: 'キャンセル', logout: 'ログアウト', back: '戻る', language: '言語',
    nav_home: 'ホーム', sos_action: 'SOS発信', care_score: '防護指数',
    sos_confirm_title: '緊急SOSを発信しますか？', sos_confirm_desc: '音声アラートを再生し、現在地とアレルゲン情報をLINEに送信します。', sos_confirm_btn: 'SOSを発信する',
    dashboardSubtitle: 'パーソナル・アレルゲン防護モニタリング中',
    regTitle: 'アレルギー健康プロファイル作成', allergies: '既知のアレルゲン', none: 'なし', custom: 'カスタム', dob: '生年月日', location: '居住地域', race: '地域 / 属性', chronic: '慢性疾患', atopicDermatitis: 'アトピー性皮膚炎',
    menu_f2: 'AI 画像認識', menu_f3: 'ゲームセンター', menu_f4: 'アレルギー日誌', menu_f5: 'ダニ対策', menu_f6: 'GPS 警報', menu_f7: '緊急処置', menu_profile: 'プロフィール設定', menu_f8: 'DermaCare AI 顧問',
    f2_title: 'AI 画像アレルゲン認識', takePhoto: '撮影して解析', uploadPhoto: '画像をアップロード', analyzing: 'AIが解析中...',
    f3_title: 'アレルゲンサバイバル', btn_safe: '⭕ 安全', btn_danger: '🚨 危険',
    btn_sos: 'SOS 緊急', warning_result: '警告！リスク成分を検出', safe_result: '安全確認済み', unknown_allergen: '不明', btn_send: '送信'
  },
  'ko-KR': {
    appTitle: '異起舒膚｜DermaCare: 전방위 피부 케어 및 알레르겐 AI 시스템', login: '로그인', register: '등록', username: '헬스 ID', password: '비밀번호', submit: '제출', cancel: '취소', logout: '로그아웃', back: '뒤로', language: '언어',
    nav_home: '홈', sos_action: '긴급 호출', care_score: '안전 지수',
    sos_confirm_title: '긴급 SOS를 발신하시겠습니까?', sos_confirm_desc: '음성 경보를 재생하고 현재 위치와 알레르기 정보를 LINE으로 전송합니다.', sos_confirm_btn: 'SOS 발신 확인',
    dashboardSubtitle: '맞춤형 알레르기 보호 모니터링 활성',
    regTitle: '알레르기 건강 프로필 생성', allergies: '알려진 알레르겐', none: '없음', custom: '사용자 정의', dob: '생년월일', location: '거주 지역', race: '지역 / 인종', chronic: '만성 질환', atopicDermatitis: '아토피 피부염',
    menu_f2: 'AI 이미지 인식', menu_f3: '게임 센터', menu_f4: '알레르기 일지', menu_f5: '진드기 관리', menu_f6: 'GPS 경보', menu_f7: '응급 처치', menu_profile: '프로필 및 설정', menu_f8: 'DermaCare AI 어드바이저',
    f2_title: 'AI 이미지 알레르겐 인식', takePhoto: '촬영 스캔', uploadPhoto: '사진 업로드', analyzing: 'AI 분석 중...',
    f3_title: '알레르겐 서바이벌', btn_safe: '⭕ 안전', btn_danger: '🚨 위험',
    btn_sos: 'SOS 긴급', warning_result: '경고! 위험 성분 감지', safe_result: '안전 확인됨', unknown_allergen: '알 수 없음', btn_send: '전송'
  },
  'es-ES': {
    appTitle: 'DermaCare: Sistema Inteligente de Cuidado de la Piel y Alérgenos', login: 'Iniciar sesión', register: 'Registrarse', username: 'ID de Salud', password: 'Contraseña', submit: 'Enviar', cancel: 'Cancelar', logout: 'Cerrar sesión', back: 'Volver', language: 'Idioma',
    nav_home: 'Inicio', sos_action: 'Activar SOS', care_score: 'Índice de Seguridad',
    sos_confirm_title: '¿Confirmar SOS de emergencia?', sos_confirm_desc: 'Se emitirá una alerta de voz y se enviará su ubicación GPS y perfil de alergias a LINE.', sos_confirm_btn: 'Sí, activar SOS',
    dashboardSubtitle: 'Protección personal contra alérgenos activa',
    regTitle: 'Crear Perfil de Salud y Alergias', allergies: 'Alergias Conocidas', none: 'Ninguno', custom: 'Personalizado', dob: 'Fecha de Nacimiento', location: 'Área de Vivienda', race: 'Región / Etnia', chronic: 'Condiciones Crónicas', atopicDermatitis: 'Dermatitis Atópica',
    menu_f2: 'Escaneo AI', menu_f3: 'Centro de Juegos', menu_f4: 'Diario de Alergias', menu_f5: 'Control de Ácaros', menu_f6: 'Alerta GPS', menu_f7: 'Ayuda de Emergencia', menu_profile: 'Perfil y Ajustes', menu_f8: 'Asesor IA DermaCare',
    f2_title: 'Reconocimiento de Alérgenos IA', takePhoto: 'Escanear Foto', uploadPhoto: 'Subir Foto', analyzing: 'Analizando con IA...',
    f3_title: 'Supervivencia de Alergias', btn_safe: '⭕ Seguro', btn_danger: '🚨 Peligro',
    btn_sos: 'SOS Emergencia', warning_result: '¡Alerta! Alérgeno detectado', safe_result: 'Seguro — Sin alérgenos detectados', unknown_allergen: 'Desconocido', btn_send: 'Enviar'
  },
  'fr-FR': {
    appTitle: 'DermaCare : Système Intelligent Complet de Soins de la Peau et des Allergènes', login: 'Connexion', register: 'Inscription', username: 'Identifiant Santé (DermaCare ID)', password: 'Mot de passe', submit: 'Valider', cancel: 'Annuler', logout: 'Déconnexion', back: 'Retour', language: 'Langue',
    nav_home: 'Accueil', sos_action: 'Activer SOS', care_score: 'Indice de Sécurité',
    sos_confirm_title: 'Confirmer le SOS d’urgence ?', sos_confirm_desc: 'Une alerte vocale sera diffusée et votre position GPS ainsi que votre profil allergique seront envoyés sur LINE.', sos_confirm_btn: 'Déclencher SOS',
    dashboardSubtitle: 'Protection personnelle contre les allergènes active', themeSelect: 'Couleur du thème', theme_teal: 'Bleu sarcelle', theme_blue: 'Bleu océan', theme_rose: 'Rose', theme_purple: 'Lavande', theme_amber: 'Ambre',
    regTitle: 'Créer un Profil Santé et Allergies', allergies: 'Allergies connues', airAllergy: 'Allergènes aériens', foodAllergy: 'Allergènes alimentaires', cosmeticAllergy: 'Allergènes cosmétiques', none: 'Aucun', custom: 'Personnalisé', dob: 'Date de naissance', location: 'Lieu de résidence', race: 'Origine / Région', chronic: 'Maladies chroniques', atopicDermatitis: 'Dermatite atopique', avatarHint: 'Appuyez sur l’appareil photo pour changer la photo',
    dust: 'Acariens', pollen: 'Pollen', mold: 'Moisissures', pet: 'Poils d’animaux', peanut: 'Arachide', milk: 'Lait', egg: 'Œuf', seafood: 'Fruits de mer', fragrance: 'Parfum', preservative: 'Conservateurs', alcohol: 'Alcool',
    menu_f2: 'Scan IA', menu_f3: 'Centre de Jeux', menu_f4: 'Journal d’Allergies', menu_f5: 'Soin Anti-Acariens', menu_f6: 'Alerte GPS', menu_f7: 'Aide d’Urgence', menu_profile: 'Profil et Paramètres', menu_f8: 'Conseiller IA DermaCare',
    f2_title: 'Reconnaissance IA des Allergènes', f2_desc: 'Photographiez menus, étiquettes d’ingrédients ou cosmétiques dans toute langue pour un dépistage IA instantané.', takePhoto: 'Prendre une photo', uploadPhoto: 'Importer une photo', openCamera: 'Ouvrir la caméra', captureBtn: 'Capturer', reselectBtn: 'Reprendre', analyzing: 'Analyse IA en cours...',
    f3_title: 'Jeu de Survie Allergies', f3_desc: 'Relevez le défi d’identifier rapidement les objets sûrs ou dangereux du quotidien avant la fin du temps !', startQuiz: 'Commencer le jeu', startQuizQA: 'Commencer le quiz', generatingQuiz: 'L’IA prépare votre jeu personnalisé...', quizScore: 'Votre score', btn_safe: '⭕ Sûr', btn_danger: '🚨 Danger', game_over: 'Partie terminée', combo: 'Combo', score: 'Score', play_again: 'Rejouer', review_mistakes: 'Revoir les erreurs', timeout: 'Temps écoulé',
    f4_title: 'Journal d’Allergies et Tendances', addLog: 'Ajouter une entrée', logItem: 'Élément exposé (Aliment / Cosmétique / Env.)', logSymptoms: 'Symptômes observés', analyzeLog: 'Rapport Clinique IA',
    f5_title: 'Maison Saine et Anti-Acariens', f5_envTitle: 'Température et Humidité Intérieures', temp: 'Température', humidity: 'Humidité', warningMite: '⚠️ Risque élevé d’acariens à cette température et humidité. Déshumidification recommandée.', warningDry: '⚠️ Faible humidité détectée. Risque accru de sécheresse cutanée ou de poussée d’eczéma.', warningMold: '⚠️ Humidité excessive détectée. Risque élevé de moisissures et d’acariens.', envSafe: '✅ La température et l’humidité intérieures sont optimales.', f5_cleanTitle: 'Calendrier d’Entretien Préventif', pillow: 'Oreillers / Draps', duvet: 'Housse de couette', pad: 'Protège-matelas', cleanedToday: 'Enregistrer le nettoyage du jour',
    f6_title: 'Alerte Allergie Locale GPS', getLocation: 'Localiser', f6_desc: 'Analysez la météo locale et la qualité de l’air en temps réel pour évaluer vos risques allergiques.',
    f7_title: 'Urgence et Cliniques à Proximité', f7_desc: 'Saisissez l’exposition et vos symptômes pour des conseils immédiats et les cliniques proches.', f7_item_label: 'Élément suspecté', f7_symptoms_label: 'Symptômes actuels', f7_get_advice: 'Obtenir des conseils', f7_map_title: 'Hôpitaux et Cliniques Proches',
    f7_gen_doc_msg: 'Générer une Carte Médicale Multilingue (GPS)', f7_doc_card_title: 'Carte de Traduction Médicale', f7_play_audio: '🔊 Lire l’audio au médecin', f7_stop_audio: '⏹️ Arrêter l’audio',
    errRequired: 'Veuillez remplir tous les champs obligatoires.', errLoginFailed: 'Identifiant ou mot de passe incorrect.', saveSuccess: 'Enregistré avec succès !', sysConnecting: 'Connexion...', usernameTaken: 'Cet identifiant est déjà utilisé', errRequiredField: 'Ce champ est obligatoire', locPlaceholder: 'ex. Paris, climat tempéré',
    lineApiBtn: 'Sync Alertes', lineModalTitle: 'Paramètres de Sync Alertes (LINE)', lineApiUrlLabel: 'URL Webhook / API', lineBotLinkLabel: 'Lien d’invitation Bot LINE / Famille', saveClose: 'Enregistrer et fermer', close: 'Fermer',
    game_hub_title: 'Centre de Jeux et Défis', game_survival_title: 'Jeu de Survie Allergies', game_survival_desc: 'Contre la montre : repérez les objets sûrs ou dangereux', game_quiz_title: 'Quiz Prévention Allergies', game_quiz_desc: 'Testez vos connaissances sur la sécurité allergique et les premiers secours', back_to_hub: 'Retour au centre de jeux', new_badge_msg: 'Jalon débloqué',
    ai_greeting: 'Bonjour ! Je suis votre copilote IA DermaCare. Posez-moi vos questions sur la sécurité des ingrédients, la dermatite atopique ou la prévention quotidienne.', align_barcode: 'Alignez le code-barres dans le cadre', btn_query: 'Rechercher', drawing: 'Génération de l’analyse visuelle...', badge_first_shield: 'Protection Active', badge_survivor: 'Certifié Prévention', badge_ai_eye: 'Expert Scan IA', badge_log_master: 'Pro du Suivi', btn_sos: 'SOS Urgence',
    toast_login_success: 'Connexion réussie !', toast_save_failed: 'Échec de l’enregistrement : ', toast_mic_unsupported: 'La reconnaissance vocale n’est pas prise en charge sur ce navigateur', toast_mic_error: 'Erreur de saisie vocale', toast_sos_triggered: 'SOS activé. Diffusion de l’alerte vocale et envoi de la position !', toast_game_gen_failed: 'Échec de la préparation du jeu. Veuillez réessayer.', toast_camera_error: 'Accès à la caméra impossible.', toast_img_gen_failed: 'Analyse visuelle indisponible, passage au radar de risques.', toast_quiz_gen_failed: 'Échec de la préparation du quiz. Veuillez réessayer.', toast_log_added: 'Entrée ajoutée !', toast_clean_recorded: 'Nettoyage enregistré !', toast_doc_gen_failed: 'Impossible de générer la carte médicale.', toast_hosp_fallback: 'Passage à l’annuaire médical de secours.', toast_line_sent: 'Alerte synchronisée via API !',
    suspectedLabel: 'Allergènes suspectés / non confirmés', suspectedPlaceholder: 'ex. Sensibilité suspectée au kiwi', quiz_exp: 'Note clinique :', camera_aim: 'Visez l’étiquette avec la caméra', camera_passport: 'Scanner étiquette / menu', camera_barcode: 'Scanner code-barres', btn_back_scan: '← Scanner à nouveau',
    game_chat_desc: 'Copilote allergie personnalisé 24h/24', scan_barcode: 'Scanner code-barres', start_analysis: 'Lancer l’analyse', generate_breakdown: 'Générer l’analyse visuelle des ingrédients', breakdown_title: 'Analyse Visuelle des Ingrédients', send_to_line: 'Synchroniser sur LINE', mic_lang_label: 'Langue vocale :', mic_lang_default: '(Suivre l’interface)', chat_placeholder: 'Posez votre question sur les allergies...', ai_detective_name: 'Copilote IA DermaCare', download_word: 'Exporter le rapport',
    warning_result: 'Alerte ! Allergène potentiel détecté', safe_result: 'Validé — Aucun allergène détecté',
    f4_history: 'Historique', f4_chart_title: 'Fréquence des Déclencheurs', f4_generate: 'Générer le rapport IA', f4_click_analyze: 'Appuyez ci-dessus pour générer votre rapport de tendances', f4_analyzing: 'Analyse...', f4_no_data: 'Aucune donnée enregistrée',
    f5_calendar_title: 'Calendrier Anti-Acariens', f5_days_left: '', f5_days: ' jours restants', f5_overdue: 'En retard — Nettoyage recommandé', f5_chart_title: 'Tendance des cycles (Objectif : ', f5_chart_title_end: ' jours)', f5_target: 'Cycle cible', f5_need_more_data: 'Ajoutez plus d’entrées pour afficher la courbe', f5_no_clean_record: 'Aucun entretien enregistré', f5_no_record: 'Aucune donnée',
    f6_map_title: 'Carte GPS et Risques Locaux', f6_click_locate: 'Localiser et évaluer', humid: 'Humidité', aqi: 'IQA',
    f7_assessment: 'Évaluation et Conseils d’Urgence', f7_input_hint: 'Saisissez l’exposition et les symptômes ci-dessus pour des conseils immédiats', f7_locate_hospitals: 'Trouver des cliniques proches', f7_searching: 'Recherche...', f7_click_locate_hospitals: 'Appuyez ci-dessus pour localiser les hôpitaux proches', f7_map_hint: 'À titre indicatif uniquement. En cas d’urgence vitale, appelez immédiatement les secours locaux.',
    ai_passport: 'Passeport Allergie IA', take_photo: 'Scan Caméra', upload_photo: 'Importer Image', barcode_input_placeholder: 'Entrez un code-barres ou nom de produit', barcode_search: 'Rechercher', barcode_query: 'Recherche Produit et Code-Barres',
    take_barcode_photo: 'Scanner le code-barres', scanning_barcode: 'Lecture du code-barres et recherche...', or_manual_input: 'Ou rechercher manuellement par nom', fallback_radar_title: 'Radar d’Analyse des Risques IA',
    unknown_allergen: 'Non identifié', perfect_clear: '🎉 Précision de 100 % atteinte !', btn_send: 'Envoyer', translating_gps: 'Localisation et traduction de la carte médicale...', drawing_image: 'Génération du visuel des ingrédients...', send_line: 'Synchroniser sur LINE'
  },
  'vi-VN': {
    appTitle: 'DermaCare: Hệ thống Chăm sóc Da & Phòng ngừa Dị ứng Toàn diện bằng AI', login: 'Đăng nhập', register: 'Đăng ký', username: 'ID Sức khỏe (DermaCare ID)', password: 'Mật khẩu', submit: 'Gửi', cancel: 'Hủy', logout: 'Đăng xuất', back: 'Quay lại', language: 'Ngôn ngữ',
    nav_home: 'Trang chủ', sos_action: 'Kích hoạt SOS', care_score: 'Chỉ số An toàn',
    sos_confirm_title: 'Xác nhận gọi SOS khẩn cấp?', sos_confirm_desc: 'Hệ thống sẽ phát cảnh báo giọng nói và gửi vị trí GPS cùng hồ sơ dị ứng của bạn qua LINE.', sos_confirm_btn: 'Kích hoạt SOS',
    dashboardSubtitle: 'Đang bảo vệ dị ứng cá nhân', themeSelect: 'Màu giao diện', theme_teal: 'Xanh ngọc', theme_blue: 'Xanh đại dương', theme_rose: 'Hồng phấn', theme_purple: 'Tím oải hương', theme_amber: 'Cam hoàng hôn',
    regTitle: 'Tạo Hồ sơ Sức khỏe & Dị ứng', allergies: 'Dị ứng đã biết', airAllergy: 'Dị nguyên không khí', foodAllergy: 'Dị nguyên thực phẩm', cosmeticAllergy: 'Dị nguyên mỹ phẩm', none: 'Không có', custom: 'Tự nhập', dob: 'Ngày sinh', location: 'Khu vực sinh sống', race: 'Chủng tộc / Khu vực', chronic: 'Bệnh mãn tính', atopicDermatitis: 'Viêm da cơ địa', avatarHint: 'Chạm vào máy ảnh để đổi ảnh đại diện',
    dust: 'Mạt bụi', pollen: 'Phấn hoa', mold: 'Nấm mốc', pet: 'Lông thú cưng', peanut: 'Đậu phộng', milk: 'Sữa', egg: 'Trứng', seafood: 'Hải sản', fragrance: 'Hương liệu', preservative: 'Chất bảo quản', alcohol: 'Cồn',
    menu_f2: 'Quét ảnh AI', menu_f3: 'Trung tâm Trò chơi', menu_f4: 'Nhật ký Dị ứng', menu_f5: 'Chống Mạt bụi', menu_f6: 'Cảnh báo GPS', menu_f7: 'Cấp cứu Khẩn', menu_profile: 'Hồ sơ & Cài đặt', menu_f8: 'Cố vấn AI DermaCare',
    f2_title: 'Nhận diện Dị nguyên qua Ảnh AI', f2_desc: 'Chụp thực đơn, nhãn thành phần hoặc mỹ phẩm bằng mọi ngôn ngữ để sàng lọc dị ứng tức thì bằng AI.', takePhoto: 'Chụp ảnh', uploadPhoto: 'Tải ảnh lên', openCamera: 'Mở máy ảnh', captureBtn: 'Chụp', reselectBtn: 'Chụp lại', analyzing: 'AI đang phân tích...',
    f3_title: 'Trò chơi Sinh tồn Dị ứng', f3_desc: 'Thử thách nhận diện nhanh vật dụng an toàn và nguy hiểm hằng ngày trước khi hết giờ!', startQuiz: 'Bắt đầu chơi', startQuizQA: 'Bắt đầu đố vui', generatingQuiz: 'AI đang tạo trò chơi cá nhân hóa...', quizScore: 'Điểm của bạn', btn_safe: '⭕ An toàn', btn_danger: '🚨 Nguy hiểm', game_over: 'Kết thúc', combo: 'Liên tiếp', score: 'Điểm', play_again: 'Chơi lại', review_mistakes: 'Xem lại lỗi sai', timeout: 'Hết giờ',
    f4_title: 'Nhật ký Dị ứng & Phân tích Xu hướng', addLog: 'Thêm ghi chép', logItem: 'Tác nhân tiếp xúc (Thực phẩm / Mỹ phẩm / Môi trường)', logSymptoms: 'Triệu chứng quan sát', analyzeLog: 'Báo cáo Xu hướng Lâm sàng AI',
    f5_title: 'Nhà thông minh & Chống Mạt bụi', f5_envTitle: 'Giám sát Nhiệt độ & Độ ẩm Trong nhà', temp: 'Nhiệt độ', humidity: 'Độ ẩm', warningMite: '⚠️ Nguy cơ mạt bụi cao ở nhiệt độ và độ ẩm hiện tại. Khuyến nghị bật hút ẩm.', warningDry: '⚠️ Độ ẩm thấp. Tăng nguy cơ khô da hoặc bùng phát chàm.', warningMold: '⚠️ Độ ẩm quá cao. Nguy cơ cao phát triển nấm mốc và mạt bụi.', envSafe: '✅ Nhiệt độ và độ ẩm trong nhà ở mức lý tưởng.', f5_cleanTitle: 'Lịch Vệ sinh Phòng ngừa', pillow: 'Vỏ gối / Ga giường', duvet: 'Vỏ chăn', pad: 'Tấm bảo vệ nệm', cleanedToday: 'Ghi nhận đã giặt hôm nay',
    f6_title: 'Cảnh báo Dị ứng Địa phương GPS', getLocation: 'Định vị', f6_desc: 'Phân tích thời tiết và chất lượng không khí theo thời gian thực để dự báo nguy cơ dị ứng.',
    f7_title: 'Hỗ trợ Khẩn cấp & Phòng khám Gần đây', f7_desc: 'Nhập tác nhân tiếp xúc và triệu chứng để nhận hướng dẫn sơ cứu và tìm phòng khám gần nhất.', f7_item_label: 'Tác nhân nghi ngờ tiếp xúc', f7_symptoms_label: 'Triệu chứng hiện tại', f7_get_advice: 'Nhận hướng dẫn sơ cứu', f7_map_title: 'Bệnh viện & Phòng khám Gần đây',
    f7_gen_doc_msg: 'Tạo Thẻ Y tế Đa ngôn ngữ (Tự động định vị)', f7_doc_card_title: 'Thẻ Dịch thuật Y tế Đa ngôn ngữ', f7_play_audio: '🔊 Phát âm thanh cho bác sĩ', f7_stop_audio: '⏹️ Dừng phát',
    errRequired: 'Vui lòng điền đầy đủ các trường bắt buộc.', errLoginFailed: 'Sai ID hoặc mật khẩu.', saveSuccess: 'Đã lưu thành công!', sysConnecting: 'Đang kết nối...', usernameTaken: 'ID này đã được đăng ký', errRequiredField: 'Trường này là bắt buộc', locPlaceholder: 'vd. Hà Nội, khí hậu ẩm',
    lineApiBtn: 'Đồng bộ Cảnh báo', lineModalTitle: 'Cài đặt Đồng bộ Cảnh báo (LINE)', lineApiUrlLabel: 'Đường dẫn Webhook / API', lineBotLinkLabel: 'Liên kết mời LINE Bot / Nhóm gia đình', saveClose: 'Lưu & Đóng', close: 'Đóng',
    game_hub_title: 'Trung tâm Trò chơi & Thử thách', game_survival_title: 'Trò chơi Sinh tồn Dị ứng', game_survival_desc: 'Chạy đua với thời gian để phân biệt vật an toàn và nguy hiểm', game_quiz_title: 'Đố vui Kiến thức Dị ứng', game_quiz_desc: 'Kiểm tra kiến thức phòng tránh dị ứng và sơ cứu cá nhân', back_to_hub: 'Quay lại Trung tâm Trò chơi', new_badge_msg: 'Mở khóa Cột mốc mới',
    ai_greeting: 'Xin chào! Tôi là Trợ lý AI DermaCare. Hãy hỏi tôi bất cứ điều gì về độ an toàn thành phần, chăm sóc viêm da cơ địa hoặc phòng ngừa hằng ngày.', align_barcode: 'Căn chỉnh mã vạch vào trong khung', btn_query: 'Tìm kiếm', drawing: 'Đang tạo hình ảnh phân tích...', badge_first_shield: 'Đã bật Bảo vệ', badge_survivor: 'Chứng nhận Diễn tập', badge_ai_eye: 'Chuyên gia Quét AI', badge_log_master: 'Chuyên gia Theo dõi', btn_sos: 'SOS Khẩn cấp',
    toast_login_success: 'Đăng nhập thành công!', toast_save_failed: 'Lưu thất bại: ', toast_mic_unsupported: 'Trình duyệt này không hỗ trợ nhận diện giọng nói', toast_mic_error: 'Lỗi nhập liệu giọng nói', toast_sos_triggered: 'Đã kích hoạt SOS khẩn cấp. Đang phát cảnh báo và gửi vị trí!', toast_game_gen_failed: 'Không thể tạo tình huống. Vui lòng thử lại.', toast_camera_error: 'Không thể truy cập máy ảnh.', toast_img_gen_failed: 'Không thể tạo ảnh thành phần, đã chuyển sang biểu đồ radar.', toast_quiz_gen_failed: 'Không thể tạo bài kiểm tra. Vui lòng thử lại.', toast_log_added: 'Đã thêm ghi chép!', toast_clean_recorded: 'Đã ghi nhận chu kỳ vệ sinh!', toast_doc_gen_failed: 'Không thể tạo thẻ y tế.', toast_hosp_fallback: 'Đã chuyển sang danh bạ y tế dự phòng.', toast_line_sent: 'Đã đồng bộ cảnh báo qua API!',
    suspectedLabel: 'Dị nguyên nghi ngờ / chưa xác nhận', suspectedPlaceholder: 'vd. Nghi ngờ nhạy cảm với kiwi', quiz_exp: 'Ghi chú lâm sàng:', camera_aim: 'Hướng máy ảnh vào nhãn thành phần', camera_passport: 'Quét Nhãn / Thực đơn', camera_barcode: 'Quét Mã vạch', btn_back_scan: '← Quét lại',
    game_chat_desc: 'Trợ lý phòng ngừa dị ứng cá nhân 24/7', scan_barcode: 'Quét Mã vạch', start_analysis: 'Bắt đầu Sàng lọc', generate_breakdown: 'Tạo Sơ đồ Phân tích Thành phần', breakdown_title: 'Phân tích Thành phần Trực quan', send_to_line: 'Đồng bộ Báo cáo qua LINE', mic_lang_label: 'Ngôn ngữ giọng nói:', mic_lang_default: '(Theo giao diện)', chat_placeholder: 'Nhập câu hỏi về phòng tránh dị ứng...', ai_detective_name: 'Cố vấn AI DermaCare', download_word: 'Xuất Báo cáo',
    warning_result: 'Cảnh báo! Phát hiện dị nguyên tiềm ẩn', safe_result: 'An toàn — Không phát hiện dị nguyên trùng khớp',
    f4_history: 'Lịch sử Ghi chép', f4_chart_title: 'Biểu đồ Tần suất Tác nhân', f4_generate: 'Tạo Báo cáo AI', f4_click_analyze: 'Nhấn phía trên để tạo báo cáo xu hướng', f4_analyzing: 'Đang phân tích...', f4_no_data: 'Chưa có dữ liệu',
    f5_calendar_title: 'Lịch Vệ sinh Chống Mạt bụi', f5_days_left: 'Còn ', f5_days: ' ngày nữa', f5_overdue: 'Quá hạn — Khuyến nghị vệ sinh ngay', f5_chart_title: 'Xu hướng Chu kỳ Giặt (Mục tiêu: ', f5_chart_title_end: ' ngày)', f5_target: 'Chu kỳ mục tiêu', f5_need_more_data: 'Thêm ghi chép để hiển thị biểu đồ', f5_no_clean_record: 'Chưa có lịch sử vệ sinh', f5_no_record: 'Chưa có dữ liệu',
    f6_map_title: 'Bản đồ Vị trí GPS & Rủi ro', f6_click_locate: 'Định vị & Đánh giá', humid: 'Độ ẩm', aqi: 'AQI',
    f7_assessment: 'Đánh giá & Hướng dẫn Khẩn cấp', f7_input_hint: 'Nhập tác nhân và triệu chứng phía trên để được hướng dẫn ngay', f7_locate_hospitals: 'Tìm Phòng khám Gần đây', f7_searching: 'Đang tìm kiếm...', f7_click_locate_hospitals: 'Nhấn phía trên để tìm bệnh viện gần đây', f7_map_hint: 'Chỉ mang tính tham khảo. Trong trường hợp nguy kịch, hãy gọi cấp cứu địa phương ngay lập tức.',
    ai_passport: 'Hộ chiếu Dị ứng AI', take_photo: 'Quét Camera', upload_photo: 'Tải Ảnh lên', barcode_input_placeholder: 'Nhập mã vạch hoặc tên sản phẩm', barcode_search: 'Tìm', barcode_query: 'Tra cứu Sản phẩm & Mã vạch Toàn cầu',
    take_barcode_photo: 'Quét Mã vạch Sản phẩm', scanning_barcode: 'Đang đọc mã vạch & tra cứu dữ liệu...', or_manual_input: 'Hoặc tìm thủ công theo tên sản phẩm', fallback_radar_title: 'Biểu đồ Radar Rủi ro AI',
    unknown_allergen: 'Chưa xác định', perfect_clear: '🎉 Đạt độ chính xác 100%!', btn_send: 'Gửi', translating_gps: 'Đang định vị & dịch thẻ y tế...', drawing_image: 'Đang tạo bố cục thành phần...', send_line: 'Đồng bộ Báo cáo qua LINE'
  },
  'th-TH': {
    appTitle: 'DermaCare: ระบบดูแลผิวและป้องกันสารก่อภูมิแพ้อัจฉริยะครบวงจรด้วย AI', login: 'เข้าสู่ระบบ', register: 'สมัครสมาชิก', username: 'รหัสสุขภาพ (DermaCare ID)', password: 'รหัสผ่าน', submit: 'ยืนยัน', cancel: 'ยกเลิก', logout: 'ออกจากระบบ', back: 'ย้อนกลับ', language: 'ภาษา',
    nav_home: 'หน้าหลัก', sos_action: 'เปิดใช้งาน SOS', care_score: 'ดัชนีความปลอดภัย',
    sos_confirm_title: 'ยืนยันการแจ้งเหตุฉุกเฉิน SOS?', sos_confirm_desc: 'ระบบจะส่งเสียงแจ้งเตือนและส่งตำแหน่ง GPS พร้อมข้อมูลภูมิแพ้ของคุณไปยัง LINE ทันที', sos_confirm_btn: 'ยืนยัน SOS',
    dashboardSubtitle: 'กำลังเฝ้าระวังสารก่อภูมิแพ้ส่วนบุคคล', themeSelect: 'สีธีมแอปพลิเคชัน', theme_teal: 'เขียวมิ้นท์', theme_blue: 'ฟ้าน้ำทะเล', theme_rose: 'ชมพูกุหลาบ', theme_purple: 'ม่วงลาเวนเดอร์', theme_amber: 'ส้มอำพัน',
    regTitle: 'สร้างโปรไฟล์สุขภาพและภูมิแพ้', allergies: 'สารก่อภูมิแพ้ที่ทราบ', airAllergy: 'สารก่อภูมิแพ้ในอากาศ', foodAllergy: 'สารก่อภูมิแพ้ในอาหาร', cosmeticAllergy: 'สารก่อภูมิแพ้ในเครื่องสำอาง', none: 'ไม่มี', custom: 'ระบุเพิ่มเติม', dob: 'วันเดือนปีเกิด', location: 'พื้นที่อยู่อาศัย', race: 'เชื้อชาติ / ภูมิภาค', chronic: 'โรคประจำตัว', atopicDermatitis: 'โรคผื่นภูมิแพ้ผิวหนัง', avatarHint: 'แตะที่ไอคอนกล้องเพื่อเปลี่ยนรูปโปรไฟล์',
    dust: 'ไรฝุ่น', pollen: 'ละอองเกสร', mold: 'เชื้อรา', pet: 'รังแคสัตว์เลี้ยง', peanut: 'ถั่วลิสง', milk: 'นม', egg: 'ไข่', seafood: 'อาหารทะเล', fragrance: 'น้ำหอม', preservative: 'สารกันเสีย', alcohol: 'แอลกอฮอล์',
    menu_f2: 'สแกนภาพ AI', menu_f3: 'ศูนย์เกม', menu_f4: 'บันทึกภูมิแพ้', menu_f5: 'ดูแลบ้านกันไรฝุ่น', menu_f6: 'แจ้งเตือน GPS', menu_f7: 'ช่วยเหลือฉุกเฉิน', menu_profile: 'โปรไฟล์และการตั้งค่า', menu_f8: 'ที่ปรึกษา AI DermaCare',
    f2_title: 'ระบบ AI ตรวจจับสารก่อภูมิแพ้จากภาพ', f2_desc: 'ถ่ายภาพเมนูอาหาร ฉลากส่วนผสม หรือเครื่องสำอางในทุกภาษา เพื่อคัดกรองสารก่อภูมิแพ้ด้วย AI ทันที', takePhoto: 'ถ่ายภาพ', uploadPhoto: 'อัปโหลดรูปภาพ', openCamera: 'เปิดกล้อง', captureBtn: 'ถ่ายภาพ', reselectBtn: 'ถ่ายใหม่', analyzing: 'AI กำลังวิเคราะห์ส่วนผสม...',
    f3_title: 'เกมเอาตัวรอดจากภูมิแพ้', f3_desc: 'ท้าทายความไวในการแยกแยะสิ่งของที่ปลอดภัยและอันตรายในชีวิตประจำวันก่อนหมดเวลา!', startQuiz: 'เริ่มเกม', startQuizQA: 'เริ่มแบบทดสอบ', generatingQuiz: 'AI กำลังสร้างเกมเฉพาะสำหรับคุณ...', quizScore: 'คะแนนของคุณ', btn_safe: '⭕ ปลอดภัย', btn_danger: '🚨 อันตราย', game_over: 'จบเกม', combo: 'คอมโบ', score: 'คะแนน', play_again: 'เล่นอีกครั้ง', review_mistakes: 'ทบทวนข้อที่ผิด', timeout: 'หมดเวลา',
    f4_title: 'บันทึกภูมิแพ้และวิเคราะห์แนวโน้ม', addLog: 'เพิ่มบันทึก', logItem: 'สิ่งที่สัมผัส (อาหาร / เครื่องสำอาง / สิ่งแวดล้อม)', logSymptoms: 'อาการที่พบ', analyzeLog: 'รายงานแนวโน้มทางคลินิก AI',
    f5_title: 'บ้านอัจฉริยะและป้องกันไรฝุ่น', f5_envTitle: 'ตรวจวัดอุณหภูมิและความชื้นในห้อง', temp: 'อุณหภูมิ', humidity: 'ความชื้น', warningMite: '⚠️ ความเสี่ยงไรฝุ่นสูงในอุณหภูมิและความชื้นปัจจุบัน แนะนำให้เปิดเครื่องลดความชื้น', warningDry: '⚠️ ความชื้นต่ำ อาจกระตุ้นให้ผิวแห้งคันหรือผื่นภูมิแพ้กำเริบ', warningMold: '⚠️ ความชื้นสูงเกินไป เสี่ยงต่อการเติบโตของเชื้อราและไรฝุ่น', envSafe: '✅ อุณหภูมิและความชื้นในห้องอยู่ในเกณฑ์เหมาะสม', f5_cleanTitle: 'ตารางทำความสะอาดป้องกันไรฝุ่น', pillow: 'ปลอกหมอน / ผ้าปูที่นอน', duvet: 'ปลอกผ้านวม', pad: 'ผ้ารองกันเปื้อน', cleanedToday: 'บันทึกการซักวันนี้',
    f6_title: 'แจ้งเตือนภูมิแพ้ในพื้นที่ด้วย GPS', getLocation: 'ระบุตำแหน่ง', f6_desc: 'วิเคราะห์สภาพอากาศและคุณภาพอากาศแบบเรียลไทม์เพื่อประเมินความเสี่ยงภูมิแพ้เฉพาะบุคคล',
    f7_title: 'ช่วยเหลือฉุกเฉินและคลินิกใกล้เคียง', f7_desc: 'ระบุสิ่งที่สัมผัสและอาการปัจจุบันเพื่อรับคำแนะนำปฐมพยาบาลและค้นหาคลินิกใกล้เคียงทันที', f7_item_label: 'สิ่งที่สงสัยว่าสัมผัสหรือรับประทาน', f7_symptoms_label: 'อาการปัจจุบัน', f7_get_advice: 'รับคำแนะนำฉุกเฉิน', f7_map_title: 'โรงพยาบาลและคลินิกใกล้เคียง',
    f7_gen_doc_msg: 'สร้างบัตรสื่อสารแพทย์หลายภาษา (ระบุตำแหน่งอัตโนมัติ)', f7_doc_card_title: 'บัตรแปลภาษาทางการแพทย์', f7_play_audio: '🔊 เล่นเสียงให้แพทย์ฟัง', f7_stop_audio: '⏹️ หยุดเล่นเสียง',
    errRequired: 'กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน', errLoginFailed: 'รหัสสุขภาพหรือรหัสผ่านไม่ถูกต้อง', saveSuccess: 'บันทึกเรียบร้อยแล้ว!', sysConnecting: 'กำลังเชื่อมต่อระบบ...', usernameTaken: 'รหัสนี้ถูกใช้งานแล้ว', errRequiredField: 'จำเป็นต้องกรอกช่องนี้', locPlaceholder: 'เช่น กรุงเทพฯ, อากาศร้อนชื้น',
    lineApiBtn: 'เชื่อมต่อแจ้งเตือน', lineModalTitle: 'ตั้งค่าการแจ้งเตือน (LINE)', lineApiUrlLabel: 'ลิงก์ Webhook / API', lineBotLinkLabel: 'ลิงก์เชิญ LINE Bot / กลุ่มครอบครัว', saveClose: 'บันทึกและปิด', close: 'ปิด',
    game_hub_title: 'ศูนย์เกมและความท้าทาย', game_survival_title: 'เกมเอาตัวรอดจากภูมิแพ้', game_survival_desc: 'แข่งกับเวลา แยกแยะสิ่งของที่ปลอดภัยและอันตรายในชีวิตประจำวัน', game_quiz_title: 'แบบทดสอบความรู้ป้องกันภูมิแพ้', game_quiz_desc: 'ทดสอบความรู้ด้านความปลอดภัยและการปฐมพยาบาลเฉพาะบุคคล', back_to_hub: 'กลับสู่ศูนย์เกม', new_badge_msg: 'ปลดล็อกเหรียญรางวัลใหม่',
    ai_greeting: 'สวัสดีครับ! ผมคือที่ปรึกษา AI DermaCare ยินดีตอบทุกคำถามเกี่ยวกับความปลอดภัยของส่วนผสม การดูแลผื่นภูมิแพ้ผิวหนัง และการป้องกันในชีวิตประจำวัน', align_barcode: 'จัดบาร์โค้ดให้อยู่ในกรอบ', btn_query: 'ค้นหา', drawing: 'กำลังสร้างภาพแยกส่วนประกอบ...', badge_first_shield: 'เปิดใช้งานการป้องกัน', badge_survivor: 'ผ่านการฝึกซ้อม', badge_ai_eye: 'ผู้เชี่ยวชาญสแกน AI', badge_log_master: 'นักบันทึกมืออาชีพ', btn_sos: 'SOS ฉุกเฉิน',
    toast_login_success: 'เข้าสู่ระบบสำเร็จ!', toast_save_failed: 'บันทึกไม่สำเร็จ: ', toast_mic_unsupported: 'เบราว์เซอร์นี้ไม่รองรับการป้อนข้อมูลด้วยเสียง', toast_mic_error: 'เกิดข้อผิดพลาดในการรับเสียง', toast_sos_triggered: 'เปิดใช้งาน SOS ฉุกเฉินแล้ว กำลังส่งเสียงเตือนและแชร์ตำแหน่ง!', toast_game_gen_failed: 'สร้างสถานการณ์ไม่สำเร็จ กรุณาลองใหม่', toast_camera_error: 'ไม่สามารถเข้าถึงกล้องได้', toast_img_gen_failed: 'ไม่สามารถสร้างภาพส่วนประกอบได้ เปลี่ยนเป็นแผนภูมิเรดาร์แทน', toast_quiz_gen_failed: 'สร้างแบบทดสอบไม่สำเร็จ กรุณาลองใหม่', toast_log_added: 'เพิ่มบันทึกเรียบร้อยแล้ว!', toast_clean_recorded: 'บันทึกการทำความสะอาดแล้ว!', toast_doc_gen_failed: 'ไม่สามารถสร้างบัตรแปลภาษาแพทย์ได้', toast_hosp_fallback: 'เปลี่ยนเป็นรายชื่อสถานพยาบาลสำรองแล้ว', toast_line_sent: 'ส่งรายงานผ่าน API แจ้งเตือนแล้ว!',
    suspectedLabel: 'สารก่อภูมิแพ้ที่สงสัย / รอยืนยัน', suspectedPlaceholder: 'เช่น สงสัยว่าแพ้กีวี', quiz_exp: 'คำอธิบายเพิ่มเติม:', camera_aim: 'หันกล้องไปที่ฉลากส่วนผสม', camera_passport: 'สแกนฉลาก / เมนู', camera_barcode: 'สแกนบาร์โค้ด', btn_back_scan: '← สแกนอีกครั้ง',
    game_chat_desc: 'ผู้ช่วยปรึกษาป้องกันภูมิแพ้ส่วนตัว 24 ชม.', scan_barcode: 'สแกนบาร์โค้ด', start_analysis: 'เริ่มคัดกรอง', generate_breakdown: 'สร้างภาพแยกส่วนประกอบอาหาร', breakdown_title: 'การวิเคราะห์ส่วนประกอบแบบภาพ', send_to_line: 'ซิงค์รายงานไปยัง LINE', mic_lang_label: 'ภาษาป้อนเสียง:', mic_lang_default: '(ตามภาษาหน้าจอ)', chat_placeholder: 'พิมพ์คำถามเกี่ยวกับภูมิแพ้ของคุณ...', ai_detective_name: 'ที่ปรึกษา AI DermaCare', download_word: 'ส่งออกรายงาน',
    warning_result: 'คำเตือน! ตรวจพบส่วนผสมที่อาจก่อภูมิแพ้', safe_result: 'ปลอดภัย — ไม่พบสารก่อภูมิแพ้ที่ตรงกัน',
    f4_history: 'ประวัติการบันทึก', f4_chart_title: 'สถิติความถี่สิ่งกระตุ้น', f4_generate: 'สร้างรายงานวิเคราะห์ AI', f4_click_analyze: 'แตะปุ่มด้านบนเพื่อสร้างรายงานแนวโน้ม', f4_analyzing: 'กำลังวิเคราะห์...', f4_no_data: 'ยังไม่มีข้อมูลบันทึก',
    f5_calendar_title: 'ปฏิทินป้องกันไรฝุ่น', f5_days_left: 'เหลืออีก ', f5_days: ' วัน', f5_overdue: 'เกินกำหนด — แนะนำให้ทำความสะอาดทันที', f5_chart_title: 'แนวโน้มรอบการซัก (เป้าหมาย: ', f5_chart_title_end: ' วัน)', f5_target: 'รอบเป้าหมาย', f5_need_more_data: 'เพิ่มบันทึกอีกเพื่อแสดงกราฟแนวโน้ม', f5_no_clean_record: 'ยังไม่มีประวัติการซัก', f5_no_record: 'ยังไม่มีข้อมูล',
    f6_map_title: 'แผนที่ตำแหน่ง GPS และความเสี่ยง', f6_click_locate: 'ระบุตำแหน่งและประเมิน', humid: 'ความชื้น', aqi: 'AQI',
    f7_assessment: 'การประเมินและคำแนะนำฉุกเฉิน', f7_input_hint: 'กรอกข้อมูลด้านบนเพื่อรับคำแนะนำฉุกเฉินทันที', f7_locate_hospitals: 'ค้นหาคลินิกใกล้เคียง', f7_searching: 'กำลังค้นหา...', f7_click_locate_hospitals: 'แตะด้านบนเพื่อค้นหาโรงพยาบาลใกล้เคียง', f7_map_hint: 'ข้อมูลเพื่อการอ้างอิงเบื้องต้นเท่านั้น หากมีอาการรุนแรงโปรดโทรแจ้งหน่วยฉุกเฉินทันที',
    ai_passport: 'พาสปอร์ตภูมิแพ้ AI', take_photo: 'ถ่ายภาพสแกน', upload_photo: 'อัปโหลดรูป', barcode_input_placeholder: 'กรอกรหัสบาร์โค้ดหรือชื่อสินค้า', barcode_search: 'ค้นหา', barcode_query: 'ค้นหาสินค้าและบาร์โค้ดทั่วโลก',
    take_barcode_photo: 'เปิดกล้องสแกนบาร์โค้ด', scanning_barcode: 'กำลังอ่านบาร์โค้ดและค้นหาฐานข้อมูล...', or_manual_input: 'หรือพิมพ์ชื่อสินค้าเพื่อค้นหาด้วยตนเอง', fallback_radar_title: 'แผนภูมิเรดาร์วิเคราะห์ความเสี่ยง AI',
    unknown_allergen: 'ไม่ทราบชนิด', perfect_clear: '🎉 ถูกต้อง 100%! การคัดกรองแม่นยำมาก!', btn_send: 'ส่ง', translating_gps: 'AI กำลังระบุตำแหน่งและแปลบัตรสื่อสารแพทย์...', drawing_image: 'กำลังสร้างภาพส่วนประกอบ...', send_line: 'ซิงค์รายงานไปยัง LINE'
  }
};

// 🌐 補齊醫療識別卡表單、主頁按鈕、成分分析面板與症狀輸入提示的多語系翻譯

const extraI18n = {
  'en-US': {
    med_id_section: 'Medical ID Emergency Info (Optional)',
    blood_type: 'Blood Type',
    emergency_med: 'Emergency Meds (Enter None if N/A)',
    emergency_med_ph: 'e.g. EpiPen, Antihistamine, or None',
    emergency_contact_name: 'Emergency Contact Name',
    emergency_contact_name_ph: 'e.g. Mom / Family Member',
    emergency_contact_phone: 'Emergency Contact Phone',
    emergency_contact_phone_ph: 'e.g. +886-912-345-678',
    medical_id: 'Medical ID',
    inbox: 'Inbox',
    allergen_tags_label: 'Allergens:',
    open_med_id_tip: 'Tap to open Medical ID Card',
    f2_panel_title: 'AI Ingredient Analysis Panel',
    f2_detected_ing: 'Detected Ingredients',
    f4_item_ph: 'e.g., Seafood, Peanut cookies',
    f4_symptom_ph: 'e.g., Skin rash, Itching'
  },
  'zh-TW': {
    med_id_section: '數位醫療識別卡資訊（選填）',
    blood_type: '血型',
    emergency_med: '隨身急救藥物（如果沒有就填無）',
    emergency_med_ph: '例如：腎上腺素筆 (EpiPen)、抗組織胺，沒有請填「無」',
    emergency_contact_name: '緊急聯絡人',
    emergency_contact_name_ph: '例如：媽媽 / 家人姓名',
    emergency_contact_phone: '聯絡電話',
    emergency_contact_phone_ph: '例如：0912-345-678',
    medical_id: '醫療識別卡',
    inbox: '信箱',
    allergen_tags_label: '過敏原：',
    open_med_id_tip: '點擊開啟數位醫療識別卡',
    f2_panel_title: 'AI 成分分析面板',
    f2_detected_ing: '檢出成分清單',
    f4_item_ph: '例如：海鮮、花生醬餅乾',
    f4_symptom_ph: '例如：皮膚起疹、發癢'
  },
  'zh-CN': {
    med_id_section: '数字医疗识别卡信息（选填）',
    blood_type: '血型',
    emergency_med: '随身急救药物（如果没有就填无）',
    emergency_med_ph: '例如：肾上腺素笔 (EpiPen)、抗组胺药，没有请填“无”',
    emergency_contact_name: '紧急联系人',
    emergency_contact_name_ph: '例如：妈妈 / 家人姓名',
    emergency_contact_phone: '联系电话',
    emergency_contact_phone_ph: '例如：138-0000-0000',
    medical_id: '医疗识别卡',
    inbox: '信箱',
    allergen_tags_label: '过敏原：',
    open_med_id_tip: '点击打开数字医疗识别卡',
    f2_panel_title: 'AI 成分分析面板',
    f2_detected_ing: '检出成分清单',
    f4_item_ph: '例如：海鲜、花生酱饼干',
    f4_symptom_ph: '例如：皮肤起疹、发痒'
  },
  'ja-JP': {
    med_id_section: 'メディカルID 緊急情報（任意）',
    blood_type: '血液型',
    emergency_med: '携帯救急薬（ない場合は「なし」と入力）',
    emergency_med_ph: '例：エピペン、抗ヒスタミン薬、なし',
    emergency_contact_name: '緊急連絡先（氏名）',
    emergency_contact_name_ph: '例：母 / 家族',
    emergency_contact_phone: '緊急連絡先（電話番号）',
    emergency_contact_phone_ph: '例：090-1234-5678',
    medical_id: '医療IDカード',
    inbox: '受信箱',
    allergen_tags_label: 'アレルゲン：',
    open_med_id_tip: 'タップして医療IDカードを開く',
    f2_panel_title: 'AI 成分分析パネル',
    f2_detected_ing: '検出された成分',
    f4_item_ph: '例：シーフード、ピーナッツ',
    f4_symptom_ph: '例：発疹、かゆみ'
  },
  'ko-KR': {
    med_id_section: '의료 ID 응급 정보 (선택 사항)',
    blood_type: '혈액형',
    emergency_med: '휴대용 응급 약물 (없으면 없음 입력)',
    emergency_med_ph: '예: 에피펜, 항히스타민제 또는 없음',
    emergency_contact_name: '비상 연락처 이름',
    emergency_contact_name_ph: '예: 어머니 / 가족',
    emergency_contact_phone: '비상 연락처 전화번호',
    emergency_contact_phone_ph: '예: 010-1234-5678',
    medical_id: '의료 ID 카드',
    inbox: '알림함',
    allergen_tags_label: '알레르겐:',
    open_med_id_tip: '탭하여 의료 ID 카드 열기',
    f2_panel_title: 'AI 성분 분석 패널',
    f2_detected_ing: '검출된 성분',
    f4_item_ph: '예: 해산물, 땅콩',
    f4_symptom_ph: '예: 피부 발진, 가려움'
  },
  'es-ES': {
    med_id_section: 'Información Médica de Emergencia (Opcional)',
    blood_type: 'Tipo de Sangre',
    emergency_med: 'Medicación de Emergencia (Escriba Ninguno si no aplica)',
    emergency_med_ph: 'ej. EpiPen, Antihistamínico o Ninguno',
    emergency_contact_name: 'Contacto de Emergencia',
    emergency_contact_name_ph: 'ej. Madre / Familiar',
    emergency_contact_phone: 'Teléfono de Emergencia',
    emergency_contact_phone_ph: 'ej. +34 600 000 000',
    medical_id: 'ID Médico',
    inbox: 'Buzón',
    allergen_tags_label: 'Alérgenos:',
    open_med_id_tip: 'Toca para abrir la tarjeta médica',
    f2_panel_title: 'Panel de Análisis de Ingredientes IA',
    f2_detected_ing: 'Ingredientes Detectados',
    f4_item_ph: 'ej. Mariscos, Cacahuetes',
    f4_symptom_ph: 'ej. Erupción cutánea, Picazón'
  },
  'fr-FR': {
    med_id_section: 'Infos Médicales d’Urgence (Optionnel)',
    blood_type: 'Groupe sanguin',
    emergency_med: 'Médicaments d’urgence (Inscrire Aucun si néant)',
    emergency_med_ph: 'ex. EpiPen, Antihistaminique ou Aucun',
    emergency_contact_name: 'Nom du contact d’urgence',
    emergency_contact_name_ph: 'ex. Maman / Membre de la famille',
    emergency_contact_phone: 'Téléphone d’urgence',
    emergency_contact_phone_ph: 'ex. +33 6 00 00 00 00',
    medical_id: 'Carte Médicale',
    inbox: 'Boîte de réception',
    allergen_tags_label: 'Allergènes :',
    open_med_id_tip: 'Appuyez pour ouvrir la carte médicale',
    f2_panel_title: 'Panneau d’Analyse des Ingrédients IA',
    f2_detected_ing: 'Ingrédients détectés',
    f4_item_ph: 'ex. Fruits de mer, Biscuits aux arachides',
    f4_symptom_ph: 'ex. Éruption cutanée, Démangeaisons'
  },
  'vi-VN': {
    med_id_section: 'Thông tin Y tế Khẩn cấp (Tùy chọn)',
    blood_type: 'Nhóm máu',
    emergency_med: 'Thuốc cấp cứu mang theo (Nhập Không có nếu không dùng)',
    emergency_med_ph: 'vd. Bút tiêm EpiPen, Thuốc kháng histamin hoặc Không có',
    emergency_contact_name: 'Tên người liên hệ khẩn cấp',
    emergency_contact_name_ph: 'vd. Mẹ / Người thân',
    emergency_contact_phone: 'Số điện thoại khẩn cấp',
    emergency_contact_phone_ph: 'vd. +84 912 345 678',
    medical_id: 'Thẻ Y tế',
    inbox: 'Hộp thư',
    allergen_tags_label: 'Dị nguyên:',
    open_med_id_tip: 'Chạm để mở Thẻ Y tế',
    f2_panel_title: 'Bảng Phân tích Thành phần AI',
    f2_detected_ing: 'Thành phần phát hiện',
    f4_item_ph: 'vd. Hải sản, Bánh quy đậu phộng',
    f4_symptom_ph: 'vd. Phát ban da, Ngứa'
  },
  'th-TH': {
    med_id_section: 'ข้อมูลบัตรประจำตัวทางการแพทย์ฉุกเฉิน (ไม่บังคับ)',
    blood_type: 'กรุ๊ปเลือด',
    emergency_med: 'ยาฉุกเฉินพกติดตัว (กรอก ไม่มี หากไม่ได้พก)',
    emergency_med_ph: 'เช่น ปากกาฉีดอะดรีนาลีน (EpiPen), ยาแก้แพ้ หรือ ไม่มี',
    emergency_contact_name: 'ชื่อผู้ติดต่อฉุกเฉิน',
    emergency_contact_name_ph: 'เช่น คุณแม่ / สมาชิกในครอบครัว',
    emergency_contact_phone: 'เบอร์โทรศัพท์ฉุกเฉิน',
    emergency_contact_phone_ph: 'เช่น +66 81-234-5678',
    medical_id: 'บัตรข้อมูลแพทย์',
    inbox: 'กล่องข้อความ',
    allergen_tags_label: 'สารก่อภูมิแพ้:',
    open_med_id_tip: 'แตะเพื่อเปิดบัตรข้อมูลทางการแพทย์',
    f2_panel_title: 'แผงวิเคราะห์ส่วนผสมด้วย AI',
    f2_detected_ing: 'รายการส่วนผสมที่ตรวจพบ',
    f4_item_ph: 'เช่น อาหารทะเล, คุกกี้เนยถั่ว',
    f4_symptom_ph: 'เช่น ผื่นขึ้นตามผิวหนัง, คัน'
  }
};
Object.keys(extraI18n).forEach((k) => {
  if (i18n[k]) Object.assign(i18n[k], extraI18n[k]);
});

const tabI18n = {
  'zh-TW': {
    tab_home: '首頁',
    tab_allergy: '一般過敏功能',
    tab_emergency: '緊急情況功能',
    tab_atopic: '異位性皮膚炎功能',
    tab_play_edu: '遊戲及衛教',
    edit_account_info: '修改帳號資訊',
    line_settings_btn: '設定 LINE',
    sos_hero_hint: '點擊後將播放語音求救廣播並發送定位至 LINE',
    atopic_placeholder_title: '異位性皮膚炎功能區',
    atopic_placeholder_desc: '此區目前預留中，後續新增的異位性皮膚炎專屬功能將統一放在這裡。'
  },
  'en-US': {
    tab_home: 'Home',
    tab_allergy: 'Allergy Care',
    tab_emergency: 'Emergency',
    tab_atopic: 'Atopic Care',
    tab_play_edu: 'Games & Edu',
    edit_account_info: 'Edit Account Info',
    line_settings_btn: 'LINE Settings',
    sos_hero_hint: 'Tap to play voice alert and share GPS location to LINE',
    atopic_placeholder_title: 'Atopic Dermatitis Care Zone',
    atopic_placeholder_desc: 'Reserved space — upcoming atopic dermatitis features will be added here.'
  },
  'zh-CN': {
    tab_home: '首页',
    tab_allergy: '一般过敏功能',
    tab_emergency: '紧急情况功能',
    tab_atopic: '特应性皮炎功能',
    tab_play_edu: '游戏及卫教',
    edit_account_info: '修改账号信息',
    line_settings_btn: '设定 LINE',
    sos_hero_hint: '点击后将播放语音求救广播并发送定位至 LINE',
    atopic_placeholder_title: '特应性皮炎功能区',
    atopic_placeholder_desc: '此区目前预留中，后续新增的特应性皮炎专属功能将统一放在这里。'
  },
  'ja-JP': {
    tab_home: 'ホーム',
    tab_allergy: '一般アレルギー',
    tab_emergency: '緊急サポート',
    tab_atopic: 'アトピーケア',
    tab_play_edu: 'ゲーム・衛教',
    edit_account_info: 'アカウント編集',
    line_settings_btn: 'LINE 設定',
    sos_hero_hint: 'タップして音声警告と現在地をLINE送信',
    atopic_placeholder_title: 'アトピー性皮膚炎ケア',
    atopic_placeholder_desc: '準備中 — 今後のアトピー専用機能がここに追加されます。'
  },
  'ko-KR': {
    tab_home: '홈',
    tab_allergy: '일반 알레르기',
    tab_emergency: '응급 기능',
    tab_atopic: '아토피 케어',
    tab_play_edu: '게임·교육',
    edit_account_info: '계정 정보 수정',
    line_settings_btn: 'LINE 설정',
    sos_hero_hint: '탭하여 음성 경보 재생 및 LINE으로 위치 전송',
    atopic_placeholder_title: '아토피 피부염 전용 공간',
    atopic_placeholder_desc: '준비 중 — 향후 아토피 피부염 전용 기능이 여기에 추가됩니다.'
  },
  'es-ES': {
    tab_home: 'Inicio',
    tab_allergy: 'Alergias',
    tab_emergency: 'Emergencia',
    tab_atopic: 'Dermatitis',
    tab_play_edu: 'Juegos y Edu',
    edit_account_info: 'Editar Cuenta',
    line_settings_btn: 'Configurar LINE',
    sos_hero_hint: 'Toca para alerta de voz y enviar ubicación GPS a LINE',
    atopic_placeholder_title: 'Zona de Dermatitis Atópica',
    atopic_placeholder_desc: 'Espacio reservado — aquí se añadirán las futuras funciones de dermatitis atópica.'
  },
  'fr-FR': {
    tab_home: 'Accueil',
    tab_allergy: 'Allergies',
    tab_emergency: 'Urgence',
    tab_atopic: 'Dermatite',
    tab_play_edu: 'Jeux & Édu',
    edit_account_info: 'Modifier le Compte',
    line_settings_btn: 'Paramètres LINE',
    sos_hero_hint: 'Appuyez pour diffuser l’alerte vocale et envoyer votre GPS sur LINE',
    atopic_placeholder_title: 'Espace Dermatite Atopique',
    atopic_placeholder_desc: 'Espace réservé aux fonctionnalités dédiées à la dermatite atopique.'
  },
  'vi-VN': {
    tab_home: 'Trang chủ',
    tab_allergy: 'Dị ứng Chung',
    tab_emergency: 'Khẩn cấp',
    tab_atopic: 'Viêm da Cơ địa',
    tab_play_edu: 'Trò chơi & Giáo dục',
    edit_account_info: 'Sửa Thông tin Tài khoản',
    line_settings_btn: 'Cài đặt LINE',
    sos_hero_hint: 'Chạm để phát cảnh báo giọng nói và gửi vị trí GPS qua LINE',
    atopic_placeholder_title: 'Khu vực Viêm da Cơ địa',
    atopic_placeholder_desc: 'Khu vực dành riêng cho các tính năng chăm sóc viêm da cơ địa.'
  },
  'th-TH': {
    tab_home: 'หน้าหลัก',
    tab_allergy: 'ภูมิแพ้ทั่วไป',
    tab_emergency: 'ฉุกเฉิน',
    tab_atopic: 'ผื่นภูมิแพ้ผิวหนัง',
    tab_play_edu: 'เกมและความรู้',
    edit_account_info: 'แก้ไขข้อมูลบัญชี',
    line_settings_btn: 'ตั้งค่า LINE',
    sos_hero_hint: 'แตะเพื่อเปิดเสียงเตือนฉุกเฉินและส่งตำแหน่ง GPS ไปยัง LINE',
    atopic_placeholder_title: 'โซนดูแลโรคผื่นภูมิแพ้ผิวหนัง',
    atopic_placeholder_desc: 'พื้นที่สำหรับฟีเจอร์ดูแลโรคผื่นภูมิแพ้ผิวหนังโดยเฉพาะ'
  }
};
Object.keys(tabI18n).forEach((k) => {
  if (i18n[k]) Object.assign(i18n[k], tabI18n[k]);
});

const adI18n = {
  'zh-TW': {
    ad_m1_title: '行程足跡與誘因追蹤',
    ad_m1_desc: '快速記錄每日地點、飲食與環境，支援外食菜單拍照比對，並與發作時間交叉分析可能誘因線索。',
    ad_m2_title: '發作快照與症狀日誌',
    ad_m2_desc: '拍照保存發作當下膚況，記錄時間、持續時長、部位、癢感與痛感 0–10 分及皮膚變化，支援前後日期照片對比。',
    ad_m3_title: 'Po-SCORAD、用藥與處置追蹤',
    ad_m3_desc: '點擊互動人體圖計算 Po-SCORAD（0–103 分），並快速記錄用藥、冰敷、清洗保濕與使用後改善感受。',
    ad_m4_title: '遊戲化記錄與親子任務',
    ad_m4_desc: '結合「癢癢大掃除」AR 遊戲、「癢癢跑酷」與每日親子任務，累積舒膚點數於獎勵兌換區兌換照護用品。',
    ad_m5_title: '環境守護與塵蟎日曆',
    ad_m5_desc: '結合戶外即時氣象、室內 IoT 溫濕度／灰塵感測與空氣清淨機聯動，並依環境動態調整塵蟎清潔與通風日曆。',
    ad_m6_title: '關鍵因子分析與趨勢預測',
    ad_m6_desc: '整合所有異膚紀錄進行線性迴歸趨勢推估、反覆誘因因子排行，並一鍵匯出醫師回診摘要報告（支援 PDF 列印）。',
    ad_m7_title: 'AI 衛教與友善醫師地圖',
    ad_m7_desc: '以經確認的異膚照護知識庫進行 RAG 衛教問答、可列印居家衛教資料包，並定位查詢附近友善皮膚科與小兒過敏門診。',
    game_center_card_desc: '包含 異起舒膚 AI 顧問、過敏原生存戰限時挑戰與個人化防敏知識問答。',
    ad_coming_more: '所有異位性皮膚炎專屬核心模組皆已上線。'
  },
  'en-US': {
    ad_m1_title: 'Itinerary Footprint & Trigger Tracker',
    ad_m1_desc: 'Quickly log daily places, diet, and weather, scan dining menus, and cross-reference potential flare clues.',
    ad_m2_title: 'Flare Snapshot & Symptom Log',
    ad_m2_desc: 'Capture multi-photo flare snapshots with onset time, duration, body area, 0–10 itch/pain scales, skin changes, and before-and-after photo comparison.',
    ad_m3_title: 'Po-SCORAD, Meds & Relief Tracker',
    ad_m3_desc: 'Tap the interactive body map to calculate Po-SCORAD (0–103), and log medications, cooling packs, cleansing, and relief feedback.',
    ad_m4_title: 'Gamified Tracking & Family Quests',
    ad_m4_desc: 'Play Itch Cleanup AR & Itch Parkour, complete daily parent-child skin care quests, and redeem care rewards with points.',
    ad_m5_title: 'Environment Guard & Dust Mite Calendar',
    ad_m5_desc: 'Combines live outdoor weather/AQI, indoor IoT sensors with air purifier automation, and a dynamic dust mite cleaning & ventilation calendar.',
    ad_m6_title: 'Key Factor Analysis & Trend Forecast',
    ad_m6_desc: 'Integrates all records for linear regression trend forecasting, recurring trigger clue ranking, and printable doctor visit summaries.',
    ad_m7_title: 'AI Care Education & Friendly Clinic Map',
    ad_m7_desc: 'RAG-grounded Q&A using verified atopic dermatitis guides, printable caregiver booklets, and nearby friendly dermatology clinic map.',
    game_center_card_desc: 'Includes DermaCare AI Copilot, Allergy Survival Game, and personalized Allergy Knowledge Quiz.',
    ad_coming_more: 'All core Atopic Dermatitis modules are active.'
  },
  'zh-CN': {
    ad_m1_title: '行程足迹与诱因追踪',
    ad_m1_desc: '快速记录每日地点、饮食与环境，支持外食菜单拍照比对，并与发作时间交叉分析可能诱因线索。',
    ad_m2_title: '发作快照与症状日志',
    ad_m2_desc: '拍照保存发作当下肤况，记录时间、持续时长、部位、痒感与痛感 0–10 分及皮肤变化，支持前后日期照片对比。',
    ad_m3_title: 'Po-SCORAD、用药与处置追踪',
    ad_m3_desc: '点击互动人体图计算 Po-SCORAD（0–103 分），并快速记录用药、冰敷、清洗保湿与使用后改善感受。',
    ad_m4_title: '游戏化记录与亲子任务',
    ad_m4_desc: '结合「痒痒大扫除」AR 游戏、「痒痒跑酷」与每日亲子任务，累积舒肤点数于奖励兑换区兑换照护用品。',
    ad_m5_title: '环境守护与尘螨日历',
    ad_m5_desc: '结合户外即时气象、室内 IoT 温湿度／灰尘感测与空气清净机联动，并依环境动态调整尘螨清洁与通风日历。',
    ad_m6_title: '关键因子分析与趋势预测',
    ad_m6_desc: '整合所有特应性皮炎记录进行线性回归趋势推估、反复诱因因子排行，并一键导出医师回诊摘要报告（支持 PDF 打印）。',
    ad_m7_title: 'AI 卫教与友善医师地图',
    ad_m7_desc: '以经确认的特应性皮炎照护知识库进行 RAG 卫教问答、可打印居家卫教资料包，并定位查询附近友善皮肤科门诊。',
    game_center_card_desc: '包含 异起舒肤 AI 顾问、过敏原生存战限时挑战与个性化防敏知识问答。',
    ad_coming_more: '所有特应性皮炎专属核心模块皆已上线。'
  },
  'ja-JP': {
    ad_m1_title: '行動履歴・誘因トラッカー',
    ad_m1_desc: '毎日の場所・食事と環境を素早く記録し、外食メニュー撮影照合や発症時間とのクロス分析を行います。',
    ad_m2_title: '発作スナップ・症状日誌',
    ad_m2_desc: '発作時の皮膚を写真記録し、時間・部位・かゆみ/痛み(0〜10)や皮膚変化を保存して前後比較できます。',
    ad_m3_title: 'Po-SCORAD・服薬とケア記録',
    ad_m3_desc: '人体図タップでPo-SCORAD(0〜103)を算出し、塗り薬や冷却・保湿ケアの効果を記録します。',
    ad_m4_title: 'ゲーミフィケーション・親子ミッション',
    ad_m4_desc: '「かゆみ大掃除AR」や「かゆみパルクール」、親子ミッションでポイントを貯めてケア用品と交換できます。',
    ad_m5_title: '環境ガード・ダニ対策カレンダー',
    ad_m5_desc: '屋外気象と室内IoTセンサー・空気清浄機連動、環境に応じたダニ清掃・換気カレンダーを提供します。',
    ad_m6_title: '重要因子分析・傾向予測',
    ad_m6_desc: '全記録を統合して線形回帰で傾向予測・誘因ランキングを可視化し、診察用サマリーPDFを出力します。',
    ad_m7_title: 'AI 衛教・皮膚科マップ',
    ad_m7_desc: '確認済みアトピー衛教知識庫に基づくRAG Q&A、印刷用ケア冊子、近隣の皮膚科マップを提供します。',
    game_center_card_desc: 'AI 顧問、アレルゲンサバイバル、知識クイズをまとめて楽しめます。',
    ad_coming_more: 'アトピー専用コアモジュールは全て利用可能です。'
  },
  'ko-KR': {
    ad_m1_title: '동선 발자취 및 유발 요인 추적',
    ad_m1_desc: '일일 방문 장소, 식단과 환경을 간편히 기록하고 외식 메뉴 스캔 및 유발 요인을 교차 분석합니다.',
    ad_m2_title: '증상 스냅샷 및 증상 일지',
    ad_m2_desc: '발작 시 피부 사진과 시간, 부위, 가려움/통증(0~10), 피부 변화를 기록하고 날짜별 전후 비교를 지원합니다.',
    ad_m3_title: 'Po-SCORAD·약물 및 케어 추적',
    ad_m3_desc: '인체도 터치로 Po-SCORAD(0~103점)를 계산하고 약물·냉찜질·보습 및 개선 효과를 기록합니다.',
    ad_m4_title: '게이미피케이션 기록 및 가족 미션',
    ad_m4_desc: '가려움 대청소 AR, 가려움 파쿠르와 일일 가족 미션으로 포인트를 모아 케어 리워드로 교환하세요.',
    ad_m5_title: '환경 가드 및 진드기 달력',
    ad_m5_desc: '실외 기상과 실내 IoT 센서·공기청정기 연동, 환경 맞춤형 진드기 청소 및 환기 달력을 제공합니다.',
    ad_m6_title: '핵심 요인 분석 및 추세 예측',
    ad_m6_desc: '모든 기록을 통합해 선형 회귀 추세 예측, 유발 요인 순위 및 진료 요약 PDF를 제공합니다.',
    ad_m7_title: 'AI 교육 및 친절 피부과 지도',
    ad_m7_desc: '검증된 아토피 교육 지식 기반 RAG Q&A, 인쇄용 케어 가이드 및 주변 피부과 지도를 제공합니다.',
    game_center_card_desc: 'AI 어드바이저, 알레르겐 서바이벌 및 맞춤 지식 퀴즈가 포함되어 있습니다.',
    ad_coming_more: '모든 아토피 케어 핵심 모듈이 활성화되었습니다.'
  },
  'es-ES': {
    ad_m1_title: 'Registro de Rutas y Desencadenantes',
    ad_m1_desc: 'Registra lugares, dieta y clima rápidamente, escanea menús y cruza pistas con los brotes.',
    ad_m2_title: 'Fotos de Brotes y Diario de Síntomas',
    ad_m2_desc: 'Guarda fotos de brotes, hora, duración, zonas, picazón/dolor (0–10), cambios en la piel y comparación antes/después.',
    ad_m3_title: 'Po-SCORAD, Medicación y Cuidados',
    ad_m3_desc: 'Marca áreas en el mapa corporal para calcular Po-SCORAD (0–103) y registra medicamentos o cuidados sin fármacos.',
    ad_m4_title: 'Registro Gamificado y Misiones Familiares',
    ad_m4_desc: 'Juega Limpieza AR y Parkour, completa misiones familiares diarias y canjea recompensas de cuidado.',
    ad_m5_title: 'Guardián Ambiental y Calendario de Ácaros',
    ad_m5_desc: 'Integra clima exterior, sensores IoT interiores con purificador de aire y calendario dinámico de limpieza y ventilación.',
    ad_m6_title: 'Análisis de Factores Clave y Tendencias',
    ad_m6_desc: 'Integra todos los registros para predicción por regresión lineal, ranking de factores y resumen clínico imprimible.',
    ad_m7_title: 'Educación IA y Mapa de Clínicas',
    ad_m7_desc: 'Preguntas RAG basadas en guías verificadas, folleto imprimible de cuidado y mapa de dermatólogos cercanos.',
    game_center_card_desc: 'Incluye Asesor IA DermaCare, Supervivencia de Alergias y Cuestionario personalizado.',
    ad_coming_more: 'Todos los módulos principales de dermatitis atópica están activos.'
  },
  'fr-FR': {
    ad_m1_title: 'Suivi des Trajets et Déclencheurs',
    ad_m1_desc: 'Enregistrez rapidement lieux, repas et météo, scannez les menus et croisez les indices avec les poussées.',
    ad_m2_title: 'Photos de Poussées et Journal',
    ad_m2_desc: 'Capturez des photos de poussées avec heure, durée, zones, scores de démangeaison/douleur (0–10) et comparaison avant/après.',
    ad_m3_title: 'Po-SCORAD, Traitements et Soins',
    ad_m3_desc: 'Touchez la silhouette interactive pour calculer le Po-SCORAD (0–103) et notez médicaments, froid ou hydratation.',
    ad_m4_title: 'Suivi Ludique et Missions Famille',
    ad_m4_desc: 'Jouez à Chasse aux Acariens AR et Parkour, accomplissez les missions parents-enfants et échangez vos points.',
    ad_m5_title: 'Garde Environnement et Calendrier Acariens',
    ad_m5_desc: 'Combine météo extérieure, capteurs IoT intérieurs avec purificateur d’air et calendrier dynamique de nettoyage.',
    ad_m6_title: 'Facteurs Clés et Prévision de Tendances',
    ad_m6_desc: 'Intègre tous les suivis pour la prévision par régression linéaire, le classement des déclencheurs et le résumé PDF.',
    ad_m7_title: 'Éducation IA et Carte des Dermatologues',
    ad_m7_desc: 'Questions-réponses RAG basées sur des guides vérifiés, livret imprimable et carte des cliniques proches.',
    game_center_card_desc: 'Comprend le Conseiller IA DermaCare, le Jeu de Survie et le Quiz personnalisé.',
    ad_coming_more: 'Tous les modules principaux de dermatite atopique sont actifs.'
  },
  'vi-VN': {
    ad_m1_title: 'Theo dõi Lịch trình & Tác nhân Kích phát',
    ad_m1_desc: 'Ghi nhanh địa điểm, bữa ăn và thời tiết hằng ngày, chụp quét thực đơn và đối chiếu chéo manh mối bùng phát.',
    ad_m2_title: 'Ảnh Bùng phát & Nhật ký Triệu chứng',
    ad_m2_desc: 'Lưu ảnh vùng da bùng phát kèm thời gian, thời lượng, vị trí, điểm ngứa/đau (0–10) và so sánh ảnh trước/sau.',
    ad_m3_title: 'Po-SCORAD, Thuốc & Chăm sóc Giảm nhẹ',
    ad_m3_desc: 'Chạm sơ đồ cơ thể tương tác để tính điểm Po-SCORAD (0–103) và ghi nhận thuốc bôi, chườm lạnh, dưỡng ẩm.',
    ad_m4_title: 'Ghi chép Trò chơi hóa & Nhiệm vụ Gia đình',
    ad_m4_desc: 'Chơi game AR Diệt Mạt bụi & Parkour, hoàn thành nhiệm vụ cha mẹ - bé mỗi ngày để đổi quà chăm sóc da.',
    ad_m5_title: 'Bảo vệ Môi trường & Lịch Chống Mạt bụi',
    ad_m5_desc: 'Kết hợp thời tiết ngoài trời, cảm biến IoT trong nhà tự động bật máy lọc khí và lịch giặt giũ động.',
    ad_m6_title: 'Phân tích Yếu tố Chính & Dự báo Xu hướng',
    ad_m6_desc: 'Tổng hợp dữ liệu dự báo xu hướng hồi quy tuyến tính, xếp hạng tác nhân lặp lại và xuất PDF tóm tắt khám bệnh.',
    ad_m7_title: 'Giáo dục AI & Bản đồ Bác sĩ Thân thiện',
    ad_m7_desc: 'Hỏi đáp RAG từ cẩm nang chăm sóc đã kiểm chứng, tài liệu in PDF và bản đồ phòng khám da liễu gần bạn.',
    game_center_card_desc: 'Bao gồm Cố vấn AI DermaCare, Trò chơi Sinh tồn Dị ứng và Đố vui Kiến thức cá nhân hóa.',
    ad_coming_more: 'Tất cả mô-đun cốt lõi về viêm da cơ địa đã sẵn sàng.'
  },
  'th-TH': {
    ad_m1_title: 'ติดตามเส้นทางและตัวกระตุ้น',
    ad_m1_desc: 'บันทึกสถานที่ อาหาร และสภาพอากาศประจำวันอย่างรวดเร็ว รองรับถ่ายภาพเมนูอาหารเพื่อเทียบหาตัวกระตุ้น',
    ad_m2_title: 'ภาพถ่ายอาการกำเริบและบันทึกอาการ',
    ad_m2_desc: 'ถ่ายภาพผิวหนังขณะกำเริบ บันทึกเวลา ระยะเวลา ตำแหน่ง คะแนนคัน/เจ็บ (0–10) และเปรียบเทียบภาพก่อน-หลัง',
    ad_m3_title: 'ประเมิน Po-SCORAD ยา และการดูแล',
    ad_m3_desc: 'แตะแผนภาพร่างกายเพื่อคำนวณคะแนน Po-SCORAD (0–103) พร้อมบันทึกการใช้ยา ประคบเย็น และความชุ่มชื้น',
    ad_m4_title: 'ภารกิจครอบครัวและเกมบันทึกสุขภาพ',
    ad_m4_desc: 'เล่นเกม AR กำจัดไรฝุ่นและวิ่งผจญภัย ทำภารกิจพ่อแม่ลูกประจำวันเพื่อสะสมแต้มแลกของดูแลผิว',
    ad_m5_title: 'ผู้พิทักษ์สิ่งแวดล้อมและปฏิทินไรฝุ่น',
    ad_m5_desc: 'ผสานสภาพอากาศภายนอก เซนเซอร์ IoT ภายในบ้านพร้อมสั่งการเครื่องฟอกอากาศ และปฏิทินซักเครื่องนอนอัตโนมัติ',
    ad_m6_title: 'วิเคราะห์ปัจจัยสำคัญและพยากรณ์แนวโน้ม',
    ad_m6_desc: 'รวมข้อมูลทั้งหมดเพื่อพยากรณ์แนวโน้มเชิงเส้น จัดอันดับตัวกระตุ้นที่พบบ่อย และพิมพ์รายงานพบแพทย์ (PDF)',
    ad_m7_title: 'คลังความรู้ AI และแผนที่แพทย์ผิวหนัง',
    ad_m7_desc: 'ถาม-ตอบ RAG จากคู่มือดูแลผิวที่ผ่านการตรวจสอบ พิมพ์คู่มือดูแลบ้าน และค้นหาคลินิกผิวหนังใกล้คุณ',
    game_center_card_desc: 'รวมที่ปรึกษา AI DermaCare เกมเอาตัวรอดจากภูมิแพ้ และแบบทดสอบความรู้เฉพาะบุคคล',
    ad_coming_more: 'เปิดใช้งานโมดูลหลักสำหรับโรคผื่นภูมิแพ้ผิวหนังครบทั้งหมดแล้ว'
  }
};
Object.keys(adI18n).forEach((k) => {
  if (i18n[k]) Object.assign(i18n[k], adI18n[k]);
});

const AppContext = createContext();
const useAppContext = () => useContext(AppContext);

/* IEYI 版：不顯示阿拉伯文副標 */
const ArSub = () => null;

const CheckboxGroup = ({ title, category, options, formData, handleCheck, setFormData, t, tColor }) => (
  <div className="mb-4 bg-slate-50/80 p-4 rounded-2xl border border-slate-200/70">
    <label className={`block text-sm font-bold ${tColor.textDark} mb-2.5`}>
      {title}
      <ArSub k={category} className="text-xs font-normal text-slate-400 mt-0.5 block text-left" />
    </label>
    <div className="flex flex-wrap gap-2">
      {options.map(opt => (
        <label key={opt.val} className="flex items-center gap-1.5 bg-white px-3 py-1.5 border border-slate-200 rounded-xl shadow-sm cursor-pointer hover:border-slate-300 transition">
          <input type="checkbox" checked={formData[category].includes(opt.val)} onChange={() => handleCheck(category, opt.val)} className={`${tColor.text} ${tColor.ring} focus:ring-2 rounded outline-none cursor-pointer`} />
          <span className="text-sm text-slate-700 cursor-pointer">{opt.label}</span>
        </label>
      ))}
    </div>
    <div className="mt-2.5">
       <input type="text" placeholder={t('custom') + "..."} value={formData[`custom${category.charAt(0).toUpperCase() + category.slice(1)}`] || ''} onChange={e => setFormData(prev => ({...prev, [`custom${category.charAt(0).toUpperCase() + category.slice(1)}`]: e.target.value}))} className={`w-full text-sm bg-white border border-slate-200 p-2.5 rounded-xl focus:outline-none ${tColor.ring} focus:ring-2`} />
    </div>
  </div>
);

const LineSettingsModal = () => {
  const { showLineSettings, setShowLineSettings, lineApiUrl, setLineApiUrl, lineBotLink, setLineBotLink, baseUser, profile, setProfile, t, showToast } = useAppContext();
  if (!showLineSettings) return null;

  const handleSaveLineSettings = async () => {
    if (!baseUser || !profile) return;
    try {
      const docRef = doc(db, 'artifacts', appId, 'public', 'data', 'profiles', profile.username);
      await setDoc(docRef, { lineApiUrl, lineBotLink }, { merge: true });
      setProfile({ ...profile, lineApiUrl, lineBotLink });
      showToast(t('saveSuccess'));
      setShowLineSettings(false);
    } catch (e) {
      showToast(t('toast_save_failed') + (e.message || "Unknown error"), 'error');
    }
  };

  const qrCodeUrl = lineBotLink ? `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(lineBotLink)}` : '';
  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 transition-opacity">
      <div className="bg-white rounded-3xl w-full max-w-md p-6 shadow-2xl border border-slate-100 relative animate-[fadeIn_0.3s_ease-out]">
        <button onClick={() => setShowLineSettings(false)} className="absolute top-4 right-4 text-slate-400 hover:bg-slate-100 hover:text-slate-700 rounded-full w-8 h-8 flex items-center justify-center transition">✕</button>
        <div className="mb-5">
          <h3 className="text-xl font-bold text-slate-900 flex items-center gap-2"><span className="text-[#06C755]">LINE</span> {t('lineModalTitle')}</h3>
          <ArSub k="lineModalTitle" className="text-xs text-slate-400 font-normal mt-0.5 block text-left" />
        </div>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1.5">{t('lineApiUrlLabel')}</label>
            <input type="text" placeholder="https://script.google.com/macros/s/..." value={lineApiUrl} onChange={e => setLineApiUrl(e.target.value)} className="w-full border border-slate-200 bg-slate-50/70 p-2.5 rounded-xl focus:bg-white focus:ring-2 focus:ring-[#06C755] outline-none transition" />
          </div>
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1.5">{t('lineBotLinkLabel')}</label>
            <input type="text" placeholder="https://lin.ee/..." value={lineBotLink} onChange={e => setLineBotLink(e.target.value)} className="w-full border border-slate-200 bg-slate-50/70 p-2.5 rounded-xl focus:bg-white focus:ring-2 focus:ring-[#06C755] outline-none transition" />
          </div>
          {qrCodeUrl && (
            <div className="mt-4 p-4 bg-slate-50 rounded-2xl flex flex-col items-center border border-slate-200/80">
              <span className="text-sm font-bold text-slate-600 mb-2">Scan to invite Bot</span>
              <img src={qrCodeUrl} alt="LINE Bot QR Code" className="w-32 h-32 border bg-white p-2 rounded-xl shadow-sm" />
            </div>
          )}
          <button onClick={handleSaveLineSettings} className="w-full mt-4 bg-[#06C755] hover:bg-[#05b34c] text-white font-bold py-3 rounded-xl shadow-md transition">{t('saveClose')}</button>
        </div>
      </div>
    </div>
  );
};

const MicButton = ({ onResult, overrideLang = null }) => {
  const [localListening, setLocalListening] = useState(false);
  const [recognitionInstance, setRecognitionInstance] = useState(null);
  const { lang, showToast, t } = useAppContext();

  const toggleListen = (e) => {
    e.preventDefault(); 
    if (localListening && recognitionInstance) {
      recognitionInstance.stop();
      return;
    }
    
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) { 
      showToast(t('toast_mic_unsupported'), "error"); 
      return; 
    }
    
    const recognition = new SpeechRecognition();
    let recLang = overrideLang || lang;
    if (recLang === 'zh-TW' || recLang === 'zh-CN') recLang = 'cmn-Hant-TW'; 
    
    recognition.lang = recLang; 
    recognition.interimResults = false; 
    recognition.maxAlternatives = 1;
    
    recognition.onstart = () => { setLocalListening(true); setRecognitionInstance(recognition); };
    recognition.onresult = (event) => { onResult(event.results[0][0].transcript); };
    recognition.onerror = (event) => { 
      setLocalListening(false); setRecognitionInstance(null);
      if (event.error !== 'no-speech' && event.error !== 'aborted') showToast(t('toast_mic_error'), "error"); 
    };
    recognition.onend = () => { setLocalListening(false); setRecognitionInstance(null); };
    
    recognition.start();
  };

  return (
    <button type="button" onClick={toggleListen} className={`p-3 rounded-xl transition shadow-sm flex items-center justify-center shrink-0 ${localListening ? 'bg-rose-500 text-white animate-pulse shadow-[0_0_15px_rgba(244,63,94,0.5)]' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'}`} title="Voice Input">
      {localListening ? '🔴' : '🎤'}
    </button>
  );
};

/* 🏥 方案 2：極簡智慧醫療風頂部導覽列（支援淺色／深色模式切換） */
const TopBar = ({ showBack = true }) => {
  const { view, setView, appUser, setShowLineSettings, lang, setLang, handleLogout, t, tColor, darkMode, toggleDarkMode } = useAppContext();
  const modeTip = lang.startsWith('zh')
    ? (darkMode ? '切換至淺色模式' : '切換至深色模式')
    : (darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode');

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-[0_4px_16px_rgba(15,23,42,0.05)] transition-colors duration-300">
      <div className="max-w-6xl mx-auto flex justify-between items-center gap-3 px-4 sm:px-6 py-4 sm:py-5">
        <div className="flex items-center gap-3 min-w-0">
          {showBack && view !== 'home' && view !== 'dashboard' && (
            <button onClick={() => setView('dashboard')} className="p-2.5 sm:p-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl transition shrink-0">
              <ChevronLeft size={24} />
            </button>
          )}
          <div className={`w-11 h-11 sm:w-12 sm:h-12 rounded-2xl ${tColor.lightBg} ${tColor.text} flex items-center justify-center shrink-0 border ${tColor.borderSoft} shadow-sm`}>
            <ShieldCheck size={26} />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg md:text-xl font-extrabold text-slate-900 tracking-tight leading-snug break-words">{t('appTitle')}</h1>
            <ArSub k="appTitle" className="text-xs sm:text-sm font-medium text-slate-500 leading-tight mt-0.5 block text-left" />
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {appUser && (
            <button
              onClick={() => setShowLineSettings(true)}
              title="LINE API"
              className="bg-[#06C755] hover:bg-[#05b34c] active:scale-95 text-white text-sm sm:text-base px-3.5 sm:px-4 py-2.5 rounded-2xl shadow-sm font-bold flex items-center gap-1.5 transition whitespace-nowrap"
            >
              ⚙️ <span className="hidden md:inline">{t('lineApiBtn')}</span>
              <span className="md:hidden">LINE</span>
            </button>
          )}

          {/* ☀️ / 🌙 淺色與深色模式切換按鈕 */}
          <button
            type="button"
            onClick={toggleDarkMode}
            title={modeTip}
            aria-label={modeTip}
            className={`p-2.5 sm:p-3 rounded-2xl border transition active:scale-95 shadow-sm flex items-center justify-center shrink-0 ${
              darkMode
                ? 'bg-slate-800 hover:bg-slate-700 text-amber-300 border-slate-700'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
            }`}
          >
            {darkMode ? <Sun size={20} /> : <Moon size={20} />}
          </button>

          <select
            value={lang}
            onChange={(e) => setLang(e.target.value)}
            className="bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 rounded-2xl px-3.5 sm:px-4 py-2.5 text-sm sm:text-base font-bold outline-none cursor-pointer transition shadow-sm"
          >
            <option value="zh-TW">繁體中文</option>
            <option value="en-US">English</option>
            <option value="zh-CN">简体中文</option>
            <option value="ja-JP">日本語</option>
            <option value="ko-KR">한국어</option>
            <option value="es-ES">Español</option>
            <option value="fr-FR">Français</option>
            <option value="vi-VN">Tiếng Việt</option>
            <option value="th-TH">ไทย</option>
          </select>

          {appUser && (
            <button
              onClick={handleLogout}
              className="text-sm sm:text-base font-bold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 px-3.5 sm:px-4 py-2.5 rounded-2xl transition active:scale-95 shadow-sm whitespace-nowrap"
            >
              {t('logout')}
            </button>
          )}
        </div>
      </div>
    </header>
  );
};

/* 🏥 固定於頁面最下方的長方形導覽列（整合正方形齒輪設定按鈕） */
/* 🚨 防誤觸 SOS 確認彈窗（避免展場試用誤觸廣播） */
const SOSConfirmModal = () => {
  const { showSosConfirm, setShowSosConfirm, triggerSOS, lang, t } = useAppContext();
  if (!showSosConfirm) return null;

  const isZh = lang.startsWith('zh');
  const titleText = t('sos_confirm_title');
  const descText = t('sos_confirm_desc');
  const confirmBtnText = t('sos_confirm_btn');

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 transition-opacity">
      <div className="bg-white rounded-3xl w-full max-w-sm p-6 shadow-2xl border border-rose-100 relative animate-[fadeIn_0.25s_ease-out] text-center">
        <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 border border-rose-100 flex items-center justify-center mx-auto mb-4 shadow-sm">
          <AlertTriangle size={28} />
        </div>
        <h3 className="text-xl font-extrabold text-slate-900">{titleText}</h3>
        <p className="text-sm text-slate-500 mt-3 mb-6 leading-relaxed">{descText}</p>
        <div className="flex gap-3">
          <button
            onClick={() => setShowSosConfirm(false)}
            className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition"
          >
            {t('cancel')}
          </button>
          <button
            onClick={() => {
              setShowSosConfirm(false);
              triggerSOS();
            }}
            className="flex-1 py-3 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl shadow-md transition"
          >
            {confirmBtnText}
          </button>
        </div>
      </div>
    </div>
  );
};

/* 🪪 免 Gemini 雙語數位醫療識別卡（離線詞庫 ➔ 免費翻譯端點 ➔ 瀏覽器原生 Translator API，具防卡死逾時保護） */
const MedicalIDModal = () => {
  const { showMedicalID, setShowMedicalID, profile, lang, t, setView } = useAppContext();
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [translated, setTranslated] = useState(null);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translateSource, setTranslateSource] = useState(''); // 'offline' | 'free-api' | 'browser' | 'error'
  const [retryTick, setRetryTick] = useState(0);

  // 內建常見過敏原三語字典（離線即時對照）
  const allergenTriMap = {
    dust: { zh: '塵蟎', en: 'Dust Mites', ar: 'عث الغبار' },
    pollen: { zh: '花粉', en: 'Pollen', ar: 'حبوب اللقاح' },
    mold: { zh: '黴菌', en: 'Mold', ar: 'العفن' },
    pet: { zh: '寵物皮屑', en: 'Pet Dander', ar: 'وبر الحيوانات' },
    peanut: { zh: '花生', en: 'Peanut', ar: 'الفول السوداني' },
    milk: { zh: '牛奶', en: 'Milk', ar: 'الحليب' },
    egg: { zh: '雞蛋', en: 'Egg', ar: 'البيض' },
    seafood: { zh: '海鮮', en: 'Seafood', ar: 'المأكولات البحرية' },
    fragrance: { zh: '香料', en: 'Fragrance', ar: 'العطور' },
    preservative: { zh: '防腐劑', en: 'Preservatives', ar: 'المواد الحافظة' },
    alcohol: { zh: '酒精', en: 'Alcohol', ar: 'الكحول' }
  };

  // 第一層：常見手填醫療與過敏詞彙離線詞庫（免網路、零延遲）
  const offlineTriMap = {
    '無': { 'zh-TW': '無', 'zh-CN': '无', en: 'None', ar: 'لا يوجد' },
    '无': { 'zh-TW': '無', 'zh-CN': '无', en: 'None', ar: 'لا يوجد' },
    '沒有': { 'zh-TW': '無', 'zh-CN': '无', en: 'None', ar: 'لا يوجد' },
    '没有': { 'zh-TW': '無', 'zh-CN': '无', en: 'None', ar: 'لا يوجد' },
    'no': { 'zh-TW': '無', 'zh-CN': '无', en: 'None', ar: 'لا يوجد' },
    'none': { 'zh-TW': '無', 'zh-CN': '无', en: 'None', ar: 'لا يوجد' },
    'n/a': { 'zh-TW': '無', 'zh-CN': '无', en: 'None', ar: 'لا يوجد' },
    '堅果': { 'zh-TW': '堅果', 'zh-CN': '坚果', en: 'Nuts', ar: 'المكسرات' },
    '坚果': { 'zh-TW': '堅果', 'zh-CN': '坚果', en: 'Nuts', ar: 'المكسرات' },
    '芒果': { 'zh-TW': '芒果', 'zh-CN': '芒果', en: 'Mango', ar: 'المانجو' },
    '奇異果': { 'zh-TW': '奇異果', 'zh-CN': '猕猴桃', en: 'Kiwi', ar: 'الكيوي' },
    '麩質': { 'zh-TW': '麩質', 'zh-CN': '麸质', en: 'Gluten', ar: 'الغلوتين' },
    '小麥': { 'zh-TW': '小麥', 'zh-CN': '小麦', en: 'Wheat', ar: 'القمح' },
    '大豆': { 'zh-TW': '大豆', 'zh-CN': '大豆', en: 'Soy', ar: 'فول الصويا' },
    '芝麻': { 'zh-TW': '芝麻', 'zh-CN': '芝麻', en: 'Sesame', ar: 'السمسم' },
    '蝦': { 'zh-TW': '蝦', 'zh-CN': '虾', en: 'Shrimp', ar: 'الروبيان' },
    '蟹': { 'zh-TW': '蟹', 'zh-CN': '蟹', en: 'Crab', ar: 'السلطعون' },
    '台灣': { 'zh-TW': '台灣', 'zh-CN': '台湾', en: 'Taiwan', ar: 'تايوان' },
    '臺灣': { 'zh-TW': '臺灣', 'zh-CN': '台湾', en: 'Taiwan', ar: 'تايوان' },
    'taiwan': { 'zh-TW': '台灣', 'zh-CN': '台湾', en: 'Taiwan', ar: 'تايوان' },
    '高雄': { 'zh-TW': '高雄', 'zh-CN': '高雄', en: 'Kaohsiung', ar: 'كاوهسيونغ' },
    '台北': { 'zh-TW': '台北', 'zh-CN': '台北', en: 'Taipei', ar: 'تايبيه' },
    '氣喘': { 'zh-TW': '氣喘', 'zh-CN': '哮喘', en: 'Asthma', ar: 'الربو' },
    '哮喘': { 'zh-TW': '氣喘', 'zh-CN': '哮喘', en: 'Asthma', ar: 'الربو' },
    '糖尿病': { 'zh-TW': '糖尿病', 'zh-CN': '糖尿病', en: 'Diabetes', ar: 'مرض السكري' },
    '高血壓': { 'zh-TW': '高血壓', 'zh-CN': '高血压', en: 'Hypertension', ar: 'ارتفاع ضغط الدم' },
    '抗組織胺': { 'zh-TW': '抗組織胺', 'zh-CN': '抗组胺药', en: 'Antihistamine', ar: 'مضاد للهستامين' },
    'epipen': { 'zh-TW': '腎上腺素筆 (EpiPen)', 'zh-CN': '肾上腺素笔 (EpiPen)', en: 'EpiPen (Epinephrine)', ar: 'قلم الإبينفرين (EpiPen)' },
    '腎上腺素筆': { 'zh-TW': '腎上腺素筆', 'zh-CN': '肾上腺素笔', en: 'EpiPen (Epinephrine)', ar: 'قلم الإبينفرين (EpiPen)' },
    '類固醇': { 'zh-TW': '類固醇', 'zh-CN': '类固醇', en: 'Corticosteroid', ar: 'الكورتيكوستيرويد' },
    '類固醇藥膏': { 'zh-TW': '類固醇藥膏', 'zh-CN': '类固醇药膏', en: 'Steroid Cream', ar: 'كريم الستيرويد' },
    '爸爸': { 'zh-TW': '爸爸', 'zh-CN': '爸爸', en: 'Father', ar: 'الأب' },
    '父親': { 'zh-TW': '父親', 'zh-CN': '父亲', en: 'Father', ar: 'الأب' },
    '媽媽': { 'zh-TW': '媽媽', 'zh-CN': '妈妈', en: 'Mother', ar: 'الأم' },
    '母親': { 'zh-TW': '母親', 'zh-CN': '母亲', en: 'Mother', ar: 'الأم' }
  };

  // 整理所有使用者自行輸入的欄位
  const rawCustomAllergens = Array.from(new Set(
    [
      profile?.customFoodAllergy, profile?.customFood,
      profile?.customAirAllergy, profile?.customAir,
      profile?.customCosmeticAllergy, profile?.customCosmetic
    ]
      .filter(v => v && v.trim())
      .flatMap(v => v.split(/[,，、]+/).map(s => s.trim()).filter(Boolean))
  ));

  const userFilledPayload = {
    customAllergens: rawCustomAllergens,
    suspectedAllergy: (profile?.suspectedAllergy || '').trim(),
    emergencyMed: (profile?.emergencyMed || '').trim(),
    chronic: (profile?.chronic || '').trim(),
    location: (profile?.location || '').trim(),
    emergencyContactName: (profile?.emergencyContactName || '').trim()
  };

  const payloadKey = JSON.stringify(userFilledPayload);

  // 逾時保護工具（確保任何翻譯請求絕不無限卡住）
  const withTimeout = (promise, ms = 2500) =>
    Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))
    ]);

  const fetchWithTimeout = async (url, ms = 4000) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try {
      return await fetch(url, { signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  };

  // 簡易語系判斷
  const detectInputLang = (text) => {
    if (/[\u0600-\u06FF]/.test(text)) return 'ar';
    if (/[\u3040-\u30FF]/.test(text)) return 'ja';
    if (/[\uAC00-\uD7AF]/.test(text)) return 'ko';
    if (/[\u4E00-\u9FFF]/.test(text)) return 'zh';
    return 'en';
  };

  const mapTargetCode = (code) => {
    const map = { 'zh-TW': 'zh-TW', 'zh-CN': 'zh-CN', 'en-US': 'en', 'ja-JP': 'ja', 'ko-KR': 'ko', 'es-ES': 'es', 'fr-FR': 'fr', 'vi-VN': 'vi', 'th-TH': 'th', ar: 'ar', en: 'en' };
    return map[code] || code.split('-')[0];
  };

  const mapChromeLang = (code) => {
    if (code === 'zh-TW') return 'zh-Hant';
    if (code === 'zh-CN') return 'zh-Hans';
    return code.split('-')[0];
  };

  // 關閉視窗時停止語音
  useEffect(() => {
    if (!showMedicalID && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  }, [showMedicalID]);

  // 開啟急救卡時執行「免 Gemini 翻譯」並寫入 localStorage 快取
  useEffect(() => {
    if (!showMedicalID) return;

    const payload = JSON.parse(payloadKey);
    const uniqueTexts = Array.from(new Set([
      ...payload.customAllergens,
      payload.suspectedAllergy,
      payload.emergencyMed,
      payload.chronic,
      payload.location,
      payload.emergencyContactName
    ].filter(Boolean)));

    if (uniqueTexts.length === 0) {
      setTranslated(null);
      setIsTranslating(false);
      setTranslateSource('');
      return;
    }

    const cacheKey = `dermacare_medid_free_tr_v4_${lang}_${payloadKey}`;
    if (retryTick === 0) {
      try {
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
          const parsedCache = JSON.parse(cached);
          setTranslated(parsedCache.data);
          setTranslateSource(parsedCache.source || 'free-api');
          setIsTranslating(false);
          return;
        }
      } catch (e) {}
    }

    let isCancelled = false;

    const translateSingle = async (text, targetCode, browserPromiseCache) => {
      const clean = (text || '').trim();
      if (!clean) return { text: '', engine: 'offline' };

      const normTarget = mapTargetCode(targetCode);
      const srcBase = detectInputLang(clean);

      // 1. 離線醫療詞庫（0ms 秒回）
      const hit = offlineTriMap[clean.toLowerCase()] || offlineTriMap[clean];
      if (hit) {
        if (normTarget === 'en' && hit.en) return { text: hit.en, engine: 'offline' };
        if (normTarget === 'ar' && hit.ar) return { text: hit.ar, engine: 'offline' };
        if (hit[normTarget]) return { text: hit[normTarget], engine: 'offline' };
      }

      // 原文與目標語言相同時直接回傳原文
      if ((srcBase === 'zh' && normTarget.startsWith('zh')) || srcBase === normTarget) {
        return { text: clean, engine: 'offline' };
      }

      // 2. 免費免金鑰 Google 翻譯公開端點（4 秒逾時，最快且全裝置支援中／英／阿，不耗 Gemini）
      try {
        const gtxUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(normTarget)}&dt=t&q=${encodeURIComponent(clean)}`;
        const res = await fetchWithTimeout(gtxUrl, 4000);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data?.[0])) {
            const out = data[0].map(seg => seg?.[0] || '').join('').trim();
            if (out) return { text: out, engine: 'free-api' };
          }
        }
      } catch (e) {}

      // 3. 瀏覽器原生 Built-in Translator API（2 秒逾時＋防重複建立，斷網或前一層失敗時接手）
      if (typeof window !== 'undefined' && 'Translator' in window) {
        try {
          const chromeSrc = srcBase === 'zh' ? 'zh-Hant' : srcBase;
          const chromeDst = mapChromeLang(normTarget);
          if (chromeSrc !== chromeDst) {
            const pairKey = `${chromeSrc}->${chromeDst}`;
            if (!browserPromiseCache[pairKey]) {
              browserPromiseCache[pairKey] = (async () => {
                const status = await withTimeout(
                  window.Translator.availability({ sourceLanguage: chromeSrc, targetLanguage: chromeDst }),
                  1500
                );
                if (status !== 'available') return null;
                return await withTimeout(
                  window.Translator.create({ sourceLanguage: chromeSrc, targetLanguage: chromeDst }),
                  2000
                );
              })().catch(() => null);
            }
            const translator = await browserPromiseCache[pairKey];
            if (translator) {
              const out = await withTimeout(translator.translate(clean), 2000);
              if (out && out.trim()) return { text: out.trim(), engine: 'browser' };
            }
          }
        } catch (e) {}
      }

      // 4. MyMemory 免費翻譯端點備援（4 秒逾時）
      try {
        const pairSrc = srcBase === 'zh' ? 'zh-TW' : srcBase;
        const mmUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean)}&langpair=${encodeURIComponent(`${pairSrc}|${normTarget}`)}`;
        const res = await fetchWithTimeout(mmUrl, 4000);
        if (res.ok) {
          const data = await res.json();
          const out = data?.responseData?.translatedText;
          if (out && !String(out).toUpperCase().includes('MYMEMORY WARNING')) {
            return { text: out.trim(), engine: 'free-api' };
          }
        }
      } catch (e) {}

      return { text: '', engine: 'error' };
    };

    const runTranslation = async () => {
      setIsTranslating(true);
      const browserPromiseCache = {};
      const uiTarget = mapTargetCode(lang);
      const dict = {};
      let usedBrowser = false;
      let usedFreeApi = false;
      let hasError = false;

      try {
        await Promise.all(uniqueTexts.map(async (rawText) => {
          const [enRes, arRes, uiRes] = await Promise.all([
            translateSingle(rawText, 'en', browserPromiseCache),
            Promise.resolve({ text: '', engine: 'offline' }),
            uiTarget === 'en'
              ? Promise.resolve(null)
              : translateSingle(rawText, uiTarget, browserPromiseCache)
          ]);

          const finalUi = uiTarget === 'en' ? (enRes.text || rawText) : (uiRes?.text || rawText);
          dict[rawText] = {
            ui: finalUi,
            en: enRes.text || '',
            ar: arRes.text || ''
          };

          [enRes, arRes, uiRes].filter(Boolean).forEach(r => {
            if (r.engine === 'browser') usedBrowser = true;
            if (r.engine === 'free-api') usedFreeApi = true;
            if (r.engine === 'error') hasError = true;
          });
        }));

        // 釋放瀏覽器原生 Translator 實例
        const settledInstances = await Promise.all(Object.values(browserPromiseCache));
        settledInstances.forEach(inst => {
          try { inst?.destroy?.(); } catch (e) {}
        });

        const built = {
          customAllergens: payload.customAllergens.map(tVal => dict[tVal] || { ui: tVal, en: '', ar: '' }),
          suspectedAllergy: dict[payload.suspectedAllergy] || { ui: '', en: '', ar: '' },
          emergencyMed: dict[payload.emergencyMed] || { ui: '', en: '', ar: '' },
          chronic: dict[payload.chronic] || { ui: '', en: '', ar: '' },
          location: dict[payload.location] || { ui: '', en: '', ar: '' },
          emergencyContactName: dict[payload.emergencyContactName] || { ui: '', en: '', ar: '' }
        };

        const finalSource = usedFreeApi
          ? 'free-api'
          : usedBrowser
          ? 'browser'
          : hasError
          ? 'error'
          : 'offline';

        if (!isCancelled) {
          setTranslated(built);
          setTranslateSource(finalSource);
          if (finalSource !== 'error') {
            try {
              localStorage.setItem(cacheKey, JSON.stringify({ data: built, source: finalSource }));
            } catch (e) {}
          }
        }
      } catch (err) {
        if (!isCancelled) setTranslateSource('error');
      } finally {
        if (!isCancelled) setIsTranslating(false);
      }
    };

    runTranslation();
    return () => { isCancelled = true; };
  }, [showMedicalID, lang, payloadKey, retryTick]);

  if (!showMedicalID) return null;

  const isZh = lang.startsWith('zh');
  const isEn = lang === 'en-US';

  // 取得單一欄位的三語翻譯結果
  const resolveField = (rawText, trObj) => {
    const clean = (rawText || '').trim();
    if (!clean) return { primary: '', en: '', ar: '' };

    const offlineHit = offlineTriMap[clean.toLowerCase()] || offlineTriMap[clean];
    const en = (trObj?.en || offlineHit?.en || '').trim();
    const ar = (trObj?.ar || offlineHit?.ar || '').trim();
    const ui = (trObj?.ui || offlineHit?.[lang] || clean).trim();

    if (isEn) {
      return { primary: en || ui, en: en || ui, ar };
    }
    const primary = en && en.toLowerCase() !== ui.toLowerCase() ? `${ui} (${en})` : ui;
    return { primary, en: en || clean, ar };
  };

  // 組合標準過敏原＋自訂過敏原（全部含三語翻譯）
  const buildTagList = () => {
    const rawKeys = [
      ...(profile?.foodAllergy || []),
      ...(profile?.airAllergy || []),
      ...(profile?.cosmeticAllergy || [])
    ].filter(k => k && k !== 'none');

    const mapped = rawKeys.map(k => {
      if (allergenTriMap[k]) {
        const tri = allergenTriMap[k];
        const uiLabel = t(k) !== k ? t(k) : tri.en;
        return {
          key: k,
          primary: isEn ? tri.en : `${uiLabel} (${tri.en})`,
          ar: tri.ar,
          speakEn: tri.en
        };
      }
      return { key: k, primary: k, ar: '', speakEn: k };
    });

    const customTags = rawCustomAllergens.map((raw, idx) => {
      const tr = resolveField(raw, translated?.customAllergens?.[idx]);
      return {
        key: `custom_${idx}`,
        primary: tr.primary,
        ar: tr.ar,
        speakEn: tr.en || raw
      };
    });

    return [...mapped, ...customTags];
  };

  const allergenTags = buildTagList();
  const locTr = resolveField(userFilledPayload.location, translated?.location);
  const suspectedTr = resolveField(userFilledPayload.suspectedAllergy, translated?.suspectedAllergy);
  const medTr = resolveField(userFilledPayload.emergencyMed, translated?.emergencyMed);
  const chronicTr = resolveField(userFilledPayload.chronic, translated?.chronic);
  const contactTr = resolveField(userFilledPayload.emergencyContactName, translated?.emergencyContactName);

  const statusBannerText = () => {
    if (isTranslating) return isZh ? '正在自動翻譯您填寫的醫療資料...' : 'Translating medical details...';
    if (translateSource === 'browser') return isZh ? '✅ 已透過瀏覽器內建翻譯完成（免 API 額度）' : '✅ Translated via Built-in Browser Translator';
    if (translateSource === 'offline') return isZh ? '✅ 已透過內建離線醫療詞庫完成翻譯' : '✅ Translated via Built-in Offline Dictionary';
    if (translateSource === 'free-api') return isZh ? '✅ 已完成雙語醫療對照翻譯' : '✅ Auto-translated (EN Ready)';
    if (translateSource === 'error') return isZh ? '離線模式：顯示原文與內建詞庫' : 'Offline mode: showing built-in terms';
    return '';
  };

  const toggleSpeakCard = () => {
    if (!('speechSynthesis' in window)) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    const allergenListEn = allergenTags.map(a => a.speakEn).join(', ') || 'None specified';
    const suspectedEn = suspectedTr.en ? `Suspected allergies: ${suspectedTr.en}.` : '';
    const medEn = medTr.en && medTr.en.toLowerCase() !== 'none'
      ? `My emergency medication is: ${medTr.en}.`
      : 'No emergency medication carried.';
    const chronicEn = chronicTr.en && chronicTr.en.toLowerCase() !== 'none'
      ? `Chronic conditions: ${chronicTr.en}.`
      : '';
    const condText = profile?.atopicDermatitis ? 'I have atopic dermatitis.' : '';
    const speechText = `Medical I D. Patient ${profile?.username || ''}. Severe allergies: ${allergenListEn}. ${suspectedEn} ${condText} ${chronicEn} ${medEn} Please check my medical card for emergency contact details.`;

    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(speechText);
    utter.lang = 'en-US';
    utter.rate = 0.9;
    utter.onend = () => setIsSpeaking(false);
    utter.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const closeAndStop = () => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setIsSpeaking(false);
    setShowMedicalID(false);
  };

  return (
    <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-5">
      <div
        className="w-full max-w-md max-h-[90vh] flex flex-col rounded-3xl shadow-2xl overflow-hidden animate-[fadeIn_0.25s_ease-out]"
        style={{ backgroundColor: '#ffffff', color: '#0f172a', border: '2px solid #fecdd3' }}
      >
        {/* 頂部醫療紅識別橫幅 */}
        <div
          className="px-5 py-4 flex items-center justify-between gap-3"
          style={{ background: 'linear-gradient(135deg, #e11d48 0%, #be123c 100%)', color: '#ffffff' }}
        >
          <div className="flex items-center gap-3">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'rgba(255,255,255,0.2)', border: '1px solid rgba(255,255,255,0.35)' }}
            >
              <HeartPulse size={24} />
            </div>
            <div className="leading-tight">
              <div className="text-[11px] font-extrabold tracking-widest uppercase" style={{ color: '#ffe4e6' }}>
                MEDICAL ID • EMERGENCY CARD
              </div>
              <h3 className="text-lg font-black mt-0.5">
                {isZh ? '數位醫療識別卡' : 'Medical ID Card'}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={closeAndStop}
            className="w-9 h-9 rounded-full flex items-center justify-center transition"
            style={{ backgroundColor: 'rgba(255,255,255,0.18)', color: '#ffffff' }}
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        {/* 翻譯引擎狀態提示列 */}
        {(isTranslating || translateSource) && (
          <div
            className="px-5 py-2 flex items-center justify-between gap-2 text-xs font-bold"
            style={{
              backgroundColor: isTranslating ? '#eff6ff' : translateSource === 'error' ? '#fffbeb' : '#f0fdf4',
              borderBottom: '1px solid #e2e8f0',
              color: isTranslating ? '#1d4ed8' : translateSource === 'error' ? '#b45309' : '#15803d'
            }}
          >
            <div className="flex items-center gap-2 min-w-0">
              {isTranslating && (
                <span
                  className="w-3.5 h-3.5 rounded-full animate-spin shrink-0"
                  style={{ border: '2px solid #bfdbfe', borderTopColor: '#2563eb' }}
                />
              )}
              <span className="truncate">{statusBannerText()}</span>
            </div>
            {!isTranslating && (
              <button
                type="button"
                onClick={() => setRetryTick(c => c + 1)}
                className="px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold shrink-0 transition"
                style={{ backgroundColor: '#ffffff', color: '#334155', border: '1px solid #cbd5e1' }}
              >
                {isZh ? '重新翻譯' : 'Refresh'}
              </button>
            )}
          </div>
        )}

        {/* 卡片主體內容 */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* 個人身份與血型列 */}
          <div
            className="flex items-center gap-3.5 p-3.5 rounded-2xl"
            style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}
          >
            <img
              src={profile?.avatarBase64 || DEFAULT_AVATAR}
              alt="Avatar"
              className="w-14 h-14 rounded-full object-cover shrink-0"
              style={{ border: '2px solid #fda4af' }}
            />
            <div className="flex-1 min-w-0">
              <div className="font-black text-lg truncate" style={{ color: '#0f172a' }}>
                {profile?.username || 'User'}
              </div>
              <div className="text-xs font-semibold mt-0.5" style={{ color: '#64748b' }}>
                {isZh ? '出生日期' : 'DOB'}: {profile?.dob || '--'}
              </div>
              {locTr.primary && (
                <div className="text-xs mt-0.5 break-words" style={{ color: '#64748b' }}>
                  <span>📍 {locTr.primary}</span>
                </div>
              )}
            </div>
            <div
              className="px-3 py-2 rounded-2xl text-center shrink-0"
              style={{ backgroundColor: '#fff1f2', border: '1px solid #fecdd3' }}
            >
              <div className="text-[10px] font-bold" style={{ color: '#be123c' }}>
                {isZh ? '血型 / Blood' : 'BLOOD'}
              </div>
              <div className="text-lg font-black leading-tight mt-0.5" style={{ color: '#e11d48' }}>
                {profile?.bloodType || '--'}
              </div>
            </div>
          </div>

          {/* 高風險過敏原區塊 */}
          <div
            className="p-4 rounded-2xl"
            style={{ backgroundColor: '#fff1f2', border: '1.5px solid #fecdd3' }}
          >
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="text-xs font-black uppercase tracking-wide flex items-center gap-1.5" style={{ color: '#be123c' }}>
                <AlertTriangle size={15} />
                {isZh ? '已知過敏原 / Severe Allergies' : 'Severe Allergies'}
              </span>
            </div>

            {allergenTags.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {allergenTags.map(tag => (
                  <div
                    key={tag.key}
                    className="px-3 py-1.5 rounded-xl text-xs font-extrabold shadow-sm"
                    style={{ backgroundColor: '#ffffff', color: '#be123c', border: '1px solid #fda4af' }}
                  >
                    <span>{tag.primary}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs font-semibold" style={{ color: '#64748b' }}>
                {isZh ? '無 (None)' : 'None'}
              </div>
            )}

            {suspectedTr.primary && (
              <div
                className="mt-3 pt-2.5 text-xs font-bold"
                style={{ borderTop: '1px dashed #fda4af', color: '#b45309' }}
              >
                <div>⚠️ {isZh ? '疑似過敏原' : 'Suspected'}: {suspectedTr.primary}</div>
              </div>
            )}
          </div>

          {/* 隨身急救藥物與病史 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div
              className="p-3.5 rounded-2xl"
              style={{ backgroundColor: '#f0fdfa', border: '1px solid #ccfbf1' }}
            >
              <div className="flex items-center justify-between gap-1 mb-1">
                <span className="text-[11px] font-extrabold flex items-center gap-1" style={{ color: '#0f766e' }}>
                  <Pill size={14} /> {isZh ? '隨身急救藥物' : 'Emergency Meds'}
                </span>
              </div>
              {medTr.primary ? (
                <div className="text-sm font-bold break-words" style={{ color: '#134e4a' }}>
                  <div>{medTr.primary}</div>
                </div>
              ) : (
                <div className="text-sm font-bold" style={{ color: '#134e4a' }}>
                  {isZh ? '無 (None)' : 'None'}
                </div>
              )}
            </div>

            <div
              className="p-3.5 rounded-2xl"
              style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}
            >
              <div className="text-[11px] font-extrabold mb-1" style={{ color: '#334155' }}>
                {isZh ? '相關病史 / Conditions' : 'Medical Conditions'}
              </div>
              <div className="text-xs font-bold space-y-1.5" style={{ color: '#1e293b' }}>
                <div>
                  <div>{isZh ? '慢性病' : 'Chronic'}: {chronicTr.primary || (isZh ? '無 (None)' : 'None')}</div>
                </div>
                <div>
                  <div>
                    {isZh ? '異位性皮膚炎' : 'Atopic Dermatitis'}: {profile?.atopicDermatitis ? (isZh ? '有 (Yes)' : 'Yes') : (isZh ? '無 (No)' : 'No')}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 緊急聯絡人與一鍵撥號 */}
          <div
            className="p-4 rounded-2xl flex items-center justify-between gap-3"
            style={{ backgroundColor: '#eff6ff', border: '1px solid #bfdbfe' }}
          >
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold" style={{ color: '#1d4ed8' }}>
                {isZh ? '緊急聯絡人 / Emergency Contact' : 'Emergency Contact'}
              </div>
              <div className="text-sm font-black break-words" style={{ color: '#1e3a8a' }}>
                {contactTr.primary || (isZh ? '尚未設定聯絡人' : 'Not set')}
              </div>
              {profile?.emergencyContactPhone && (
                <div className="text-xs font-bold mt-0.5" style={{ color: '#2563eb' }}>
                  {profile.emergencyContactPhone}
                </div>
              )}
            </div>
            {profile?.emergencyContactPhone && (
              <a
                href={`tel:${profile.emergencyContactPhone.replace(/[^0-9+*#]/g, '')}`}
                className="px-4 py-2.5 rounded-xl font-bold text-xs shadow-sm flex items-center gap-1.5 shrink-0 transition active:scale-95"
                style={{ backgroundColor: '#2563eb', color: '#ffffff' }}
              >
                <Phone size={15} />
                <span>{isZh ? '立即撥打' : 'Call'}</span>
              </a>
            )}
          </div>
        </div>

        {/* 底部操作列：英文語音朗讀 + 編輯醫療卡 */}
        <div
          className="px-5 py-3.5 flex items-center gap-2.5"
          style={{ backgroundColor: '#f8fafc', borderTop: '1px solid #e2e8f0' }}
        >
          <button
            type="button"
            onClick={toggleSpeakCard}
            className="flex-1 py-2.5 px-3 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-sm transition active:scale-95"
            style={{
              backgroundColor: isSpeaking ? '#e11d48' : '#0f172a',
              color: '#ffffff'
            }}
          >
            {isSpeaking ? <VolumeX size={16} /> : <Volume2 size={16} />}
            <span>{isSpeaking ? (isZh ? '停止朗讀' : 'Stop Audio') : (isZh ? '語音播報給醫護' : 'Read Aloud (EN)')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              closeAndStop();
              setView('profile');
            }}
            className="py-2.5 px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-1.5 transition active:scale-95"
            style={{ backgroundColor: '#ffffff', color: '#334155', border: '1px solid #cbd5e1' }}
          >
            <Pencil size={15} />
            <span>{isZh ? '編輯資料' : 'Edit'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

/* 📬 通知信箱彈窗（顯示訊息時間、標記已讀、單筆刪除與清理信箱） */
const InboxModal = () => {
  const {
    showInbox, setShowInbox, inboxMessages,
    markMessageRead, markAllMessagesRead, deleteInboxMessage, clearReadMessages, clearAllMessages,
    setView, lang, t, tColor
  } = useAppContext();

  if (!showInbox) return null;

  const isZh = lang.startsWith('zh');
  const unreadCount = inboxMessages.filter(m => !m.read).length;
  const readCount = inboxMessages.filter(m => m.read).length;

  const ui = {
    title: isZh ? '通知信箱' : 'Notification Inbox',
    markAllRead: isZh ? '全部已讀' : 'Mark All Read',
    clearRead: isZh ? '清除已讀' : 'Clear Read',
    clearAll: isZh ? '清空信箱' : 'Clear All',
    unread: isZh ? '未讀' : 'Unread',
    read: isZh ? '已讀' : 'Read',
    goClean: isZh ? '前往處理' : 'Manage',
    deleteTip: isZh ? '刪除此訊息' : 'Delete message',
    markReadTip: isZh ? '標記為已讀' : 'Mark as read',
    emptyTitle: isZh ? '信箱目前是空的' : 'Your inbox is clear',
    emptyDesc: isZh ? '居家防蟎清潔提醒與重要通知都會自動收錄在這裡。' : 'Home allergen care reminders and alerts will appear here.'
  };

  const renderMessageText = (msg) => {
    const itemName = t(msg.itemKey);
    if (msg.status === 'never') {
      return {
        badge: isZh ? '尚未清潔' : 'Not Logged',
        badgeStyle: 'bg-amber-100 text-amber-800 border-amber-200',
        title: isZh ? `${itemName} 尚未有清潔紀錄` : `${itemName}: No Cleaning Record`,
        body: isZh
          ? `系統偵測到「${itemName}」尚未記錄防蟎清洗，建議儘速安排清潔以降低塵蟎過敏風險。`
          : `No preventive cleaning has been logged for ${itemName}. Schedule a wash to reduce dust mite exposure.`
      };
    }
    if (msg.status === 'overdue') {
      return {
        badge: isZh ? '已逾期需清洗' : 'Overdue',
        badgeStyle: 'bg-rose-100 text-rose-700 border-rose-200',
        title: isZh ? `${itemName} 已達建議清洗週期` : `${itemName}: Cleaning Overdue`,
        body: isZh
          ? `「${itemName}」已超過建議清洗週期${msg.days > 0 ? ` ${msg.days} 天` : ''}，請儘速清洗更換。`
          : `${itemName} is overdue for preventive washing${msg.days > 0 ? ` by ${msg.days} day(s)` : ''}. Cleaning is recommended.`
      };
    }
    return {
      badge: isZh ? '即將到期' : 'Due Soon',
      badgeStyle: 'bg-blue-100 text-blue-700 border-blue-200',
      title: isZh ? `${itemName} 即將需要清洗` : `${itemName}: Cleaning Due Soon`,
      body: isZh
        ? `「${itemName}」距離建議清洗週期僅剩 ${msg.days} 天，建議提前安排清洗。`
        : `${itemName} is due for cleaning in ${msg.days} day(s). Plan ahead to maintain allergen control.`
    };
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 transition-opacity">
      <div className="bg-white rounded-3xl w-full max-w-lg max-h-[82vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden animate-[fadeIn_0.25s_ease-out]">
        {/* 頂部標題列 */}
        <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`w-11 h-11 rounded-2xl ${tColor.lightBg} ${tColor.text} border ${tColor.borderSoft} flex items-center justify-center shrink-0`}>
              <Mail size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xl font-extrabold text-slate-900">{ui.title}</h3>
                {unreadCount > 0 && (
                  <span className="bg-rose-500 text-white text-xs font-extrabold px-2 py-0.5 rounded-full">
                    {unreadCount}
                  </span>
                )}
              </div>
            </div>
          </div>
          <button
            onClick={() => setShowInbox(false)}
            className="text-slate-400 hover:bg-slate-100 hover:text-slate-700 rounded-full w-9 h-9 flex items-center justify-center transition"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        {/* 快速清理工具列 */}
        {inboxMessages.length > 0 && (
          <div className="px-5 py-3 bg-slate-50/80 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={unreadCount === 0}
              onClick={markAllMessagesRead}
              className="text-xs font-bold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition disabled:opacity-40"
            >
              <CheckCheck size={14} /> {ui.markAllRead}
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={readCount === 0}
                onClick={clearReadMessages}
                className="text-xs font-bold text-amber-700 hover:bg-amber-100 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition disabled:opacity-40"
              >
                <Trash2 size={14} /> {ui.clearRead} ({readCount})
              </button>
              <button
                type="button"
                onClick={clearAllMessages}
                className="text-xs font-bold text-rose-600 hover:bg-rose-100 bg-rose-50 border border-rose-200 px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition"
              >
                <Trash2 size={14} /> {ui.clearAll}
              </button>
            </div>
          </div>
        )}

        {/* 訊息列表 */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {inboxMessages.length === 0 ? (
            <div className="py-12 text-center flex flex-col items-center justify-center">
              <div className="w-16 h-16 rounded-3xl bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
                <MailOpen size={30} />
              </div>
              <p className="font-bold text-slate-700">{ui.emptyTitle}</p>
              <p className="text-xs text-slate-400 mt-1 max-w-xs">{ui.emptyDesc}</p>
            </div>
          ) : (
            inboxMessages.map((msg) => {
              const info = renderMessageText(msg);
              return (
                <div
                  key={msg.id}
                  onClick={() => { if (!msg.read) markMessageRead(msg.id); }}
                  className={`p-4 rounded-2xl border transition cursor-pointer ${
                    msg.read
                      ? 'bg-slate-50/70 border-slate-200/70 opacity-85'
                      : 'bg-white border-amber-200 shadow-sm ring-1 ring-amber-100'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      {!msg.read && <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0"></span>}
                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${info.badgeStyle}`}>
                        {info.badge}
                      </span>
                      <span className={`text-[11px] font-semibold ${msg.read ? 'text-slate-400' : 'text-rose-500'}`}>
                        {msg.read ? ui.read : ui.unread}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                      {!msg.read && (
                        <button
                          type="button"
                          onClick={() => markMessageRead(msg.id)}
                          title={ui.markReadTip}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-emerald-100 text-slate-500 hover:text-emerald-700 transition"
                        >
                          <Check size={15} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => deleteInboxMessage(msg.id)}
                        title={ui.deleteTip}
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-rose-100 text-slate-500 hover:text-rose-600 transition"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  <h4 className={`text-sm font-extrabold ${msg.read ? 'text-slate-600' : 'text-slate-900'}`}>
                    {info.title}
                  </h4>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{info.body}</p>

                  <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400 flex items-center gap-1 font-medium">
                      <Clock size={12} />
                      {new Date(msg.timestamp).toLocaleString(lang === 'zh-TW' ? 'zh-TW' : 'en-US', {
                        year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
                      })}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!msg.read) markMessageRead(msg.id);
                        setShowInbox(false);
                        setView('f5');
                      }}
                      className="text-xs font-bold text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1"
                    >
                      <Calendar size={13} /> {ui.goClean} →
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

/* 🗂️ 固定於頁面最下方的五格圓角頁籤選單（凸起頁籤造型） */
const BottomBar = () => {
  const { appUser, view, setView, activeTab, setActiveTab, inboxMessages, t } = useAppContext();
  if (!appUser) return null;

  const unreadCount = inboxMessages.filter(m => !m.read).length;

  // 依據目前所在子頁面同步對應亮起的底部頁籤
  const currentTab =
    view === 'dashboard'
      ? activeTab
      : view === 'profile'
      ? 'home'
      : ['f2', 'f4', 'f5', 'f6'].includes(view)
      ? 'allergy'
      : view === 'f7'
      ? 'emergency'
      : ['f3', 'ad_quests', 'ad_edu'].includes(view)
      ? 'play_edu'
      : view.startsWith('ad_')
      ? 'atopic'
      : activeTab;

  const tabs = [
    { id: 'home', label: t('tab_home'), icon: Home, badge: unreadCount, accent: 'default' },
    { id: 'allergy', label: t('tab_allergy'), icon: ShieldCheck, badge: 0, accent: 'default' },
    { id: 'emergency', label: t('tab_emergency'), icon: AlertTriangle, badge: 0, accent: 'rose' },
    { id: 'atopic', label: t('tab_atopic'), icon: HeartPulse, badge: 0, accent: 'violet' },
    { id: 'play_edu', label: t('tab_play_edu'), icon: Gamepad2, badge: 0, accent: 'emerald' }
  ];

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    setView('dashboard');
  };

  return (
    <footer className="folder-tab-bar fixed bottom-0 left-0 right-0 z-40 pointer-events-none">
      <div className="max-w-5xl mx-auto px-1.5 sm:px-4 pt-2 flex items-end justify-center">
        {tabs.map((tab, idx) => {
          const isActive = currentTab === tab.id;
          const IconComp = tab.icon;
          const accentClass = isActive
            ? tab.accent === 'rose'
              ? 'folder-tab-active-rose'
              : tab.accent === 'violet'
              ? 'folder-tab-active-violet'
              : tab.accent === 'emerald'
              ? 'folder-tab-active-emerald'
              : 'folder-tab-active-default'
            : '';

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSelectTab(tab.id)}
              className={`pointer-events-auto relative flex-1 min-w-0 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 px-1 sm:px-3 transition-all duration-200 select-none ${
                idx > 0 ? '-ml-1 sm:-ml-1.5' : ''
              } ${
                isActive
                  ? `folder-tab-active ${accentClass} h-[68px] sm:h-[62px] rounded-t-[18px] sm:rounded-t-[22px] z-20 font-extrabold pb-1.5`
                  : 'folder-tab-inactive h-[54px] sm:h-[50px] rounded-t-[14px] sm:rounded-t-[18px] z-10 font-bold pb-1 hover:brightness-105'
              }`}
            >
              <span className="relative flex items-center justify-center shrink-0">
                <IconComp size={isActive ? 20 : 17} />
                {tab.badge > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-extrabold flex items-center justify-center shadow-sm leading-none">
                    {tab.badge}
                  </span>
                )}
              </span>
              <span className="text-[10px] sm:text-xs md:text-sm leading-tight text-center truncate max-w-full">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </footer>
  );
};

const HomeView = () => {
  const { setView, tColor, t } = useAppContext();
  const fullTitle = t('appTitle');
  const splitChar = fullTitle.includes('：') ? '：' : (fullTitle.includes(':') ? ':' : null);
  const [brandTitle, subTitle] = splitChar ? fullTitle.split(splitChar) : [fullTitle, ''];

  return (
    <div className="flex flex-col items-center justify-center min-h-[82vh] p-4">
      <div className="bg-white rounded-[2rem] shadow-[0_12px_40px_rgba(15,23,42,0.06)] border border-slate-100 p-8 sm:p-10 w-full max-w-md flex flex-col items-center">
        <div className={`w-20 h-20 ${tColor.lightBg} ${tColor.text} border ${tColor.borderSoft} rounded-3xl flex items-center justify-center mb-6 shadow-sm transition-colors duration-300`}>
          <ShieldCheck size={42} />
        </div>
        <div className="text-center mb-8 px-1">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight leading-snug">{brandTitle}</h2>
          {subTitle && <p className="text-sm sm:text-base font-medium text-slate-500 mt-1.5">{subTitle.trim()}</p>}
          <ArSub k="appTitle" className="text-sm text-slate-400 font-semibold mt-2 block" />
        </div>
        <div className="w-full space-y-3.5">
          <button onClick={() => setView('login')} className={`w-full py-3.5 ${tColor.bg} text-white rounded-2xl shadow-md ${tColor.hover} transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] font-bold`}>
            {t('login')}
            <ArSub k="login" className="text-xs font-normal text-white/90 mt-0.5 block" />
          </button>
          <button onClick={() => setView('register')} className="w-full py-3.5 bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-200 rounded-2xl shadow-sm transition-all duration-200 active:scale-[0.98] font-bold">
            {t('register')}
            <ArSub k="register" className="text-xs font-normal text-slate-500 mt-0.5 block" />
          </button>
        </div>
      </div>
    </div>
  );
};

const LoginView = () => {
  const { baseUser, setProfile, setAppUser, setView, setActiveTab, setAppTheme, t, tColor, showToast } = useAppContext();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [err, setErr] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault(); setErr(''); setIsLoading(true);
    try {
      if (!baseUser) throw new Error(t('sysConnecting'));
      const cleanUsername = username.trim().toLowerCase();
      const cleanPassword = password.trim();

      const docRef = doc(db, 'artifacts', appId, 'public', 'data', 'profiles', cleanUsername);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists() && docSnap.data().password === cleanPassword) {
        const loadedProfile = { username: cleanUsername, exp: 0, ...docSnap.data() };
        setProfile(loadedProfile);
        if (loadedProfile.themeColor) setAppTheme(loadedProfile.themeColor);
        setAppUser(cleanUsername);
        setActiveTab('home');
        setView('dashboard');
        showToast(t('toast_login_success'), "success");
      } else {
        setErr(t('errLoginFailed'));
      }
    } catch (error) {
      setErr(error.message || t('errLoginFailed'));
    }
    setIsLoading(false);
  };
  return (
    <div className="p-4 max-w-md mx-auto mt-8">
      <div className="bg-white p-7 rounded-3xl shadow-[0_12px_40px_rgba(15,23,42,0.05)] border border-slate-100">
        <div className="mb-6 text-center">
          <h2 className="text-2xl font-extrabold text-slate-900">{t('login')}</h2>
          <ArSub k="login" className="text-sm text-slate-400 font-medium mt-0.5 block" />
        </div>
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">{t('username')}</label>
            <input type="text" required value={username} onInvalid={e => e.target.setCustomValidity(t('errRequiredField'))} onChange={e => { e.target.setCustomValidity(''); setUsername(e.target.value); }} className={`block w-full rounded-xl bg-slate-50/70 focus:bg-white border border-slate-200 p-3 outline-none focus:ring-2 ${tColor.ring} ${tColor.focusBorder} transition`} />
          </div>
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">{t('password')}</label>
            <div className="relative">
              <input type={showPassword ? "text" : "password"} required value={password} onInvalid={e => e.target.setCustomValidity(t('errRequiredField'))} onChange={e => { e.target.setCustomValidity(''); setPassword(e.target.value); }} className={`block w-full rounded-xl bg-slate-50/70 focus:bg-white border border-slate-200 p-3 outline-none focus:ring-2 ${tColor.ring} ${tColor.focusBorder} pr-10 transition`} />
              <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-700 transition">
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>
          {err && <p className="text-rose-500 text-sm font-medium">{err}</p>}
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => setView('home')} className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition">{t('cancel')}</button>
            <button type="submit" disabled={isLoading} className={`flex-1 py-3 font-bold ${tColor.bg} ${tColor.hover} text-white rounded-xl shadow-md ${tColor.disabledBg} transition-colors duration-300`}>{isLoading ? '...' : t('submit')}</button>
          </div>
        </form>
      </div>
    </div>
  );
};

const ProfileFormView = ({ isEdit = false }) => {
  const { baseUser, profile, setProfile, setAppUser, setView, setActiveTab, appTheme, setAppTheme, lang, t, tColor, showToast } = useAppContext();
  const isZh = lang.startsWith('zh');
  const AD_MED_OPTIONS = isZh
    ? ['類固醇藥膏', '非類固醇藥膏', '保濕修護乳液', '凡士林／修護霜', '口服抗組織胺']
    : ['Steroid Ointment', 'Non-Steroid Cream', 'Moisturizer', 'Petroleum / Barrier Cream', 'Oral Antihistamine'];
  const AD_AREA_OPTIONS = isZh
    ? ['左手肘內側', '右手肘內側', '左膝窩', '右膝窩', '臉頰／下巴', '頸部／耳後', '手腕／手背', '腳踝／足背', '軀幹／背部']
    : ['Left Inner Elbow', 'Right Inner Elbow', 'Left Behind Knee', 'Right Behind Knee', 'Cheeks / Chin', 'Neck / Behind Ears', 'Wrists / Hands', 'Ankles / Feet', 'Torso / Back'];

  const [formData, setFormData] = useState({
    username: '', password: '', airAllergy: [], foodAllergy: [], cosmeticAllergy: [],
    customAir: '', customFood: '', customCosmetic: '', dob: '', location: '', race: '', chronic: '',
    atopicDermatitis: false, adRegularMeds: [], adRegularMedsCustom: '', adFrequentAreas: [], adFrequentAreasCustom: '',
    avatarBase64: '', themeColor: appTheme, suspectedAllergy: '', exp: 0,
    bloodType: '', emergencyMed: '', emergencyContactName: '', emergencyContactPhone: ''
  });
  const [showPassword, setShowPassword] = useState(false);
  const [err, setErr] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isEdit && profile) {
      setFormData(prev => ({
        ...prev,
        ...profile,
        adRegularMeds: Array.isArray(profile.adRegularMeds) ? profile.adRegularMeds : [],
        adRegularMedsCustom: profile.adRegularMedsCustom || '',
        adFrequentAreas: Array.isArray(profile.adFrequentAreas) ? profile.adFrequentAreas : [],
        adFrequentAreasCustom: profile.adFrequentAreasCustom || '',
        themeColor: profile.themeColor || 'teal'
      }));
    }
  }, [isEdit, profile]);

  const toggleAdArrayField = (fieldKey, value) => {
    setFormData(prev => {
      const list = Array.isArray(prev[fieldKey]) ? prev[fieldKey] : [];
      const next = list.includes(value) ? list.filter(item => item !== value) : [...list, value];
      return { ...prev, [fieldKey]: next };
    });
  };

  const handleAvatarChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_SIZE = 250;
          const minDim = Math.min(img.width, img.height);
          canvas.width = MAX_SIZE; canvas.height = MAX_SIZE;
          const ctx = canvas.getContext('2d');
          const sx = (img.width - minDim) / 2, sy = (img.height - minDim) / 2;
          ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, MAX_SIZE, MAX_SIZE);
          setFormData(prev => ({ ...prev, avatarBase64: canvas.toDataURL('image/jpeg', 0.8) }));
        };
        img.src = event.target.result;
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCheck = (category, value) => {
    setFormData(prev => {
      let current = [...prev[category]];
      if (value === 'none') return { ...prev, [category]: ['none'] };
      current = current.filter(item => item !== 'none');
      if (current.includes(value)) current = current.filter(item => item !== value);
      else current.push(value);
      return { ...prev, [category]: current };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault(); setErr(''); setIsSaving(true);
    try {
      if (!baseUser) throw new Error(t('sysConnecting'));
      const cleanUsername = formData.username.trim().toLowerCase();
      const cleanPassword = formData.password.trim();

      const targetUsername = isEdit ? profile.username : cleanUsername;
      if (!targetUsername || (!isEdit && !cleanPassword)) { setErr(t('errRequired')); setIsSaving(false); return; }
      
      const docRef = doc(db, 'artifacts', appId, 'public', 'data', 'profiles', targetUsername);
      if (!isEdit) {
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) { setErr(t('usernameTaken')); setIsSaving(false); return; }
      }
      
      const dataToSave = { ...formData, username: targetUsername };
      if (!isEdit) dataToSave.password = cleanPassword;
      if (isEdit) delete dataToSave.password;
      
      await setDoc(docRef, dataToSave, { merge: true });
      
      showToast(t('saveSuccess'));
      const newProfile = { ...profile, ...dataToSave, username: targetUsername };
      setProfile(newProfile);
      setAppTheme(dataToSave.themeColor || 'teal');
      setAppUser(targetUsername);
      setActiveTab('home');
      setView('dashboard');
    } catch (error) {
      setErr(error.message || t('errLoginFailed'));
    }
    setIsSaving(false);
  };

  return (
    <div className="p-4 max-w-lg mx-auto pb-12">
      <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-slate-100">
        <div className="mb-6 text-center">
          <h2 className="text-2xl font-extrabold text-slate-900">{isEdit ? t('menu_profile') : t('regTitle')}</h2>
          <ArSub k={isEdit ? 'menu_profile' : 'regTitle'} className="text-sm text-slate-400 font-medium mt-0.5 block" />
        </div>
        
        <div className="flex flex-col items-center mb-8">
          <div className="relative group cursor-pointer">
            <img src={formData.avatarBase64 || DEFAULT_AVATAR} alt="Avatar" className={`w-28 h-28 rounded-full object-cover border-4 ${tColor.borderLight} shadow-md group-hover:opacity-80 transition-colors duration-300`} />
            <label className="absolute bottom-0 right-0 bg-white p-2.5 rounded-full shadow-lg border border-slate-200 cursor-pointer hover:bg-slate-50 transition transform hover:scale-110 flex items-center justify-center">
              <span className="text-xl leading-none">📷</span>
              <input type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
            </label>
          </div>
          <p className="text-xs text-slate-400 mt-3 font-semibold mb-2">{t('avatarHint')}</p>

          {isEdit && (
            <div className="w-full max-w-sm mt-4 pt-5 border-t border-slate-100 flex flex-col items-center">
              <div className="text-center mb-4">
                <h3 className="font-bold text-slate-800 text-sm">{t('themeSelect')}</h3>
                <ArSub k="themeSelect" className="text-xs text-slate-400 font-normal mt-0.5 block" />
              </div>
              <div className="flex flex-wrap justify-center gap-4">
                {Object.keys(THEMES).map(key => (
                  <button key={key} type="button" onClick={() => setFormData(prev => ({...prev, themeColor: key}))} title={t(THEMES[key].name)} className={`w-11 h-11 rounded-full ${THEMES[key].mainBg} shadow-md transition transform hover:scale-110 flex items-center justify-center ${formData.themeColor === key ? `ring-4 ring-offset-2 ${THEMES[key].ring}` : ''}`}>
                     {formData.themeColor === key && <span className="text-white font-bold text-lg leading-none">✓</span>}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {!isEdit && (
            <>
              <div><label className="block text-sm font-bold text-slate-700 mb-1">{t('username')}*</label><input type="text" required value={formData.username} onChange={e => setFormData({...formData, username: e.target.value})} className={`w-full border border-slate-200 bg-slate-50/70 focus:bg-white p-2.5 rounded-xl outline-none focus:ring-2 ${tColor.ring} ${tColor.focusBorder} transition`} /></div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">{t('password')}*</label>
                <div className="relative">
                  <input type={showPassword ? "text" : "password"} required value={formData.password} onChange={e => setFormData({...formData, password: e.target.value})} className={`w-full border border-slate-200 bg-slate-50/70 focus:bg-white p-2.5 rounded-xl outline-none focus:ring-2 ${tColor.ring} ${tColor.focusBorder} pr-10 transition`} />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-700 transition">
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>
            </>
          )}

          <div className="border-t border-slate-100 pt-5">
            <div className="mb-3">
              <h3 className="font-bold text-slate-800">{t('allergies')}</h3>
              <ArSub k="allergies" className="text-xs text-slate-400 font-normal mt-0.5 block text-left" />
            </div>
            <CheckboxGroup title={t('airAllergy')} category="airAllergy" options={[{val:'none', label: t('none')}, {val:'dust', label: t('dust')}, {val:'pollen', label: t('pollen')}, {val:'mold', label: t('mold')}, {val:'pet', label: t('pet')}]} formData={formData} handleCheck={handleCheck} setFormData={setFormData} t={t} tColor={tColor} />
            <CheckboxGroup title={t('foodAllergy')} category="foodAllergy" options={[{val:'none', label: t('none')}, {val:'peanut', label: t('peanut')}, {val:'milk', label: t('milk')}, {val:'egg', label: t('egg')}, {val:'seafood', label: t('seafood')}]} formData={formData} handleCheck={handleCheck} setFormData={setFormData} t={t} tColor={tColor} />
            <CheckboxGroup title={t('cosmeticAllergy')} category="cosmeticAllergy" options={[{val:'none', label: t('none')}, {val:'fragrance', label: t('fragrance')}, {val:'preservative', label: t('preservative')}, {val:'alcohol', label: t('alcohol')}]} formData={formData} handleCheck={handleCheck} setFormData={setFormData} t={t} tColor={tColor} />
          </div>

          <div className="mt-4 bg-amber-50/70 p-4 rounded-2xl border border-amber-200/70">
            <label className="block text-sm font-bold text-amber-700 mb-2">
              {t('suspectedLabel')}
              <ArSub k="suspectedLabel" className="text-xs font-normal text-amber-600/80 mt-0.5 block text-left" />
            </label>
            <input type="text" value={formData.suspectedAllergy || ''} onChange={e => setFormData({...formData, suspectedAllergy: e.target.value})} placeholder={t('suspectedPlaceholder')} className="w-full border border-amber-200 bg-white p-3 rounded-xl outline-none focus:ring-2 focus:ring-amber-400 focus:border-amber-400 transition" />
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">{t('dob')}*</label>
            <input 
              type={formData.dob ? "date" : "text"}
              placeholder="YYYY-MM-DD"
              required 
              onFocus={(e) => { e.target.type = 'date'; try { e.target.showPicker(); } catch(err) {} }}
              onBlur={(e) => { if (!e.target.value) e.target.type = 'text'; }}
              value={formData.dob ? formData.dob.replace(/\//g, '-').split('-').map((p,i)=>i>0?p.padStart(2,'0'):p).join('-') : ''} 
              onChange={e => setFormData({...formData, dob: e.target.value})} 
              className={`w-full border border-slate-200 p-3 rounded-xl outline-none focus:ring-2 ${tColor.ring} ${tColor.focusBorder} bg-slate-50/70 focus:bg-white transition cursor-pointer`} 
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">{t('location')}*</label>
            <input type="text" required value={formData.location} onChange={e => setFormData({...formData, location: e.target.value})} placeholder={t('locPlaceholder')} className={`w-full border border-slate-200 bg-slate-50/70 focus:bg-white p-3 rounded-xl outline-none focus:ring-2 ${tColor.ring} ${tColor.focusBorder} transition`} />
          </div>
          
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">{t('race')}*</label>
            <input type="text" required value={formData.race} onChange={e => setFormData({...formData, race: e.target.value})} placeholder="e.g. Asian, Caucasian..." className={`w-full border border-slate-200 bg-slate-50/70 focus:bg-white p-3 rounded-xl outline-none focus:ring-2 ${tColor.ring} ${tColor.focusBorder} transition`} />
          </div>
          
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">{t('chronic')}</label>
            <input type="text" value={formData.chronic} onChange={e => setFormData({...formData, chronic: e.target.value})} placeholder="e.g. Asthma, None" className={`w-full border border-slate-200 bg-slate-50/70 focus:bg-white p-3 rounded-xl outline-none focus:ring-2 ${tColor.ring} ${tColor.focusBorder} transition`} />
          </div>
          
          <div className="flex items-center gap-3 bg-slate-50/80 p-4 rounded-2xl border border-slate-200/80 mt-4 hover:bg-slate-100/80 transition cursor-pointer" onClick={() => setFormData({...formData, atopicDermatitis: !formData.atopicDermatitis})}>
            <input type="checkbox" id="atopicDermatitis" checked={formData.atopicDermatitis || false} onChange={e => setFormData({...formData, atopicDermatitis: e.target.checked})} onClick={e => e.stopPropagation()} className={`w-5 h-5 ${tColor.text} rounded border-slate-300 outline-none focus:ring-2 ${tColor.ring} transition`} />
            <label htmlFor="atopicDermatitis" className="text-base font-bold text-slate-700 cursor-pointer" onClick={e => e.preventDefault()}>
              {t('atopicDermatitis')}
              <ArSub k="atopicDermatitis" className="text-xs font-normal text-slate-400 mt-0.5 block text-left" />
            </label>
          </div>

          {/* 🩺 勾選異位性皮膚炎後展開：常規處方藥膏與保濕品 ＋ 常發作部位（選填，跨模組自動帶入） */}
          {formData.atopicDermatitis && (
            <div className="p-4 sm:p-5 rounded-2xl bg-violet-50/60 border border-violet-200/80 space-y-4 animate-[fadeIn_0.25s_ease-out]">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-violet-200/70">
                <div className="flex items-center gap-2">
                  <Pill size={17} className="text-violet-600 shrink-0" />
                  <h4 className="text-sm font-extrabold text-violet-900">
                    {isZh ? '異位性皮膚炎專屬設定（選填）' : 'Atopic Dermatitis Care Profile (Optional)'}
                  </h4>
                </div>
                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-white text-violet-700 border border-violet-200 shrink-0">
                  {isZh ? '跨模組自動帶入' : 'Auto-Sync'}
                </span>
              </div>

              {/* 2. 常規處方藥膏與保濕品 */}
              <div className="space-y-2">
                <label className="block text-sm font-bold text-slate-800">
                  💊 {isZh ? '常規處方藥膏與保濕品' : 'Regular Prescribed Meds & Moisturizers'}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {AD_MED_OPTIONS.map((med) => {
                    const selected = (formData.adRegularMeds || []).includes(med);
                    return (
                      <button
                        key={med}
                        type="button"
                        onClick={() => toggleAdArrayField('adRegularMeds', med)}
                        className={`text-xs font-bold px-3 py-1.5 rounded-xl border transition ${
                          selected
                            ? 'bg-violet-600 text-white border-violet-600 shadow-sm'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-violet-50'
                        }`}
                      >
                        {selected ? '✓ ' : '+ '}{med}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={formData.adRegularMedsCustom || ''}
                  onChange={e => setFormData({ ...formData, adRegularMedsCustom: e.target.value })}
                  placeholder={isZh ? '自訂藥膏或保濕品名稱（可用頓號分隔，如：普特皮、理膚寶水 B5）' : 'Custom ointment or lotion (comma-separated)'}
                  className="w-full text-sm bg-white border border-violet-200 p-2.5 rounded-xl outline-none focus:ring-2 focus:ring-violet-400 transition"
                />
              </div>

              {/* 3. 異膚常發作部位 */}
              <div className="space-y-2">
                <label className="block text-sm font-bold text-slate-800">
                  📍 {isZh ? '異膚常發作部位' : 'Frequent Flare Body Areas'}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {AD_AREA_OPTIONS.map((area) => {
                    const selected = (formData.adFrequentAreas || []).includes(area);
                    return (
                      <button
                        key={area}
                        type="button"
                        onClick={() => toggleAdArrayField('adFrequentAreas', area)}
                        className={`text-xs font-bold px-3 py-1.5 rounded-xl border transition ${
                          selected
                            ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-rose-50'
                        }`}
                      >
                        {selected ? '✓ ' : '+ '}{area}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={formData.adFrequentAreasCustom || ''}
                  onChange={e => setFormData({ ...formData, adFrequentAreasCustom: e.target.value })}
                  placeholder={isZh ? '其他常發作部位（例如：眼皮、手指關節）' : 'Other frequent areas (e.g. eyelids, knuckles)'}
                  className="w-full text-sm bg-white border border-violet-200 p-2.5 rounded-xl outline-none focus:ring-2 focus:ring-rose-400 transition"
                />
              </div>
            </div>
          )}

          {/* 🪪 數位醫療識別卡專屬欄位（全語系同步翻譯） */}
          <div className="border-t border-slate-100 pt-5 mt-5 space-y-4">
            <div>
              <div className="flex items-center gap-2">
                <HeartPulse size={18} className="text-rose-500 shrink-0" />
                <h3 className="font-bold text-slate-800">{t('med_id_section')}</h3>
              </div>
              <ArSub k="med_id_section" className="text-xs text-slate-400 font-normal mt-0.5 block text-left" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">
                  {t('blood_type')}
                  <ArSub k="blood_type" className="text-[11px] text-slate-400 font-normal block text-left mt-0.5" />
                </label>
                <select
                  value={formData.bloodType || ''}
                  onChange={e => setFormData({ ...formData, bloodType: e.target.value })}
                  className={`w-full border border-slate-200 bg-slate-50/70 focus:bg-white p-3 rounded-xl outline-none focus:ring-2 ${tColor.ring} ${tColor.focusBorder} transition`}
                >
                  <option value="">--</option>
                  <option value="A+">A+</option>
                  <option value="A-">A-</option>
                  <option value="B+">B+</option>
                  <option value="B-">B-</option>
                  <option value="O+">O+</option>
                  <option value="O-">O-</option>
                  <option value="AB+">AB+</option>
                  <option value="AB-">AB-</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">
                  {t('emergency_med')}
                  <ArSub k="emergency_med" className="text-[11px] text-slate-400 font-normal block text-left mt-0.5" />
                </label>
                <input
                  type="text"
                  value={formData.emergencyMed || ''}
                  onChange={e => setFormData({ ...formData, emergencyMed: e.target.value })}
                  placeholder={t('emergency_med_ph')}
                  className={`w-full border border-slate-200 bg-slate-50/70 focus:bg-white p-3 rounded-xl outline-none focus:ring-2 ${tColor.ring} ${tColor.focusBorder} transition`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">
                  {t('emergency_contact_name')}
                  <ArSub k="emergency_contact_name" className="text-[11px] text-slate-400 font-normal block text-left mt-0.5" />
                </label>
                <input
                  type="text"
                  value={formData.emergencyContactName || ''}
                  onChange={e => setFormData({ ...formData, emergencyContactName: e.target.value })}
                  placeholder={t('emergency_contact_name_ph')}
                  className={`w-full border border-slate-200 bg-slate-50/70 focus:bg-white p-3 rounded-xl outline-none focus:ring-2 ${tColor.ring} ${tColor.focusBorder} transition`}
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">
                  {t('emergency_contact_phone')}
                  <ArSub k="emergency_contact_phone" className="text-[11px] text-slate-400 font-normal block text-left mt-0.5" />
                </label>
                <input
                  type="text"
                  value={formData.emergencyContactPhone || ''}
                  onChange={e => setFormData({ ...formData, emergencyContactPhone: e.target.value })}
                  placeholder={t('emergency_contact_phone_ph')}
                  className={`w-full border border-slate-200 bg-slate-50/70 focus:bg-white p-3 rounded-xl outline-none focus:ring-2 ${tColor.ring} ${tColor.focusBorder} transition`}
                />
              </div>
            </div>
          </div>
          {err && <p className="text-rose-500 text-sm font-medium">{err}</p>}
          <div className="flex gap-3 pt-4">
            <button type="button" onClick={() => setView(isEdit ? 'dashboard' : 'home')} className="flex-1 py-3 font-bold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200 transition">{t('cancel')}</button>
            <button type="submit" disabled={isSaving} className={`flex-1 py-3 font-bold text-white ${tColor.bg} rounded-xl shadow-md ${tColor.hover} transition-colors duration-300`}>{isSaving ? '...' : t('submit')}</button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* 🏥 四大分頁式主控台（首頁／一般過敏功能／緊急情況功能／異位性皮膚炎功能） */
const DashboardView = () => {
  const {
    setView, activeTab, profile, t, tColor,
    inboxMessages, setShowInbox, setShowMedicalID, setShowLineSettings, setShowSosConfirm
  } = useAppContext();

  const allergyButtons = [
    { id: 'f2', key: 'menu_f2', icon: <ScanLine size={34} />, label: t('menu_f2'), badgeStyle: 'bg-blue-50 text-blue-600 ring-1 ring-blue-100' },
    { id: 'f4', key: 'menu_f4', icon: <Activity size={34} />, label: t('menu_f4'), badgeStyle: 'bg-violet-50 text-violet-600 ring-1 ring-violet-100' },
    { id: 'f5', key: 'menu_f5', icon: <Calendar size={34} />, label: t('menu_f5'), badgeStyle: 'bg-amber-50 text-amber-600 ring-1 ring-amber-100' },
    { id: 'f6', key: 'menu_f6', icon: <MapPin size={34} />, label: t('menu_f6'), badgeStyle: 'bg-sky-50 text-sky-600 ring-1 ring-sky-100' }
  ];

  const userExp = profile?.exp || 0;
  const currentBadges = BADGE_INFO.filter(b => userExp >= b.expReq);
  const unreadCount = inboxMessages.filter(m => !m.read).length;

  // 彙整主頁快速檢視的過敏原膠囊標籤
  const quickAllergens = Array.from(new Set([
    ...[...(profile?.foodAllergy || []), ...(profile?.airAllergy || []), ...(profile?.cosmeticAllergy || [])]
      .filter(k => k && k !== 'none')
      .map(k => (t(k) !== k ? t(k) : k)),
    ...[profile?.customFoodAllergy, profile?.customFood, profile?.customAirAllergy, profile?.customAir, profile?.customCosmeticAllergy, profile?.customCosmetic]
      .filter(v => v && v.trim())
      .flatMap(v => v.split(/[,，、]+/).map(s => s.trim()).filter(Boolean))
  ]));

  return (
    <div key={activeTab} className="p-4 sm:p-6 max-w-4xl mx-auto flex flex-col items-center animate-[fadeIn_0.25s_ease-out]">
      {/* ================= 第一格：首頁 ================= */}
      {activeTab === 'home' && (
        <div className="w-full space-y-6">
          {/* 原本寫 Hi, 帳號名稱 的長方形個人狀態卡片 */}
          <div className="w-full bg-white p-5 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 relative">
            <div className="flex items-start sm:items-center gap-4">
              <img src={profile?.avatarBase64 || DEFAULT_AVATAR} alt="Avatar" className={`w-16 h-16 rounded-full object-cover border-2 ${tColor?.borderLight || 'border-slate-200'} shadow-sm shrink-0`} />
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-center gap-2">
                  <h2 className="text-xl font-extrabold text-slate-900 truncate">Hi, {profile?.username}</h2>
                  <span className={`text-xs font-bold ${tColor.lightBg} ${tColor.textDark} border ${tColor.borderSoft} px-3 py-1 rounded-full shrink-0`}>
                    {t('care_score')}: {userExp}
                  </span>
                </div>
                <p className="text-sm text-slate-500 mt-0.5 mb-2">{t('dashboardSubtitle')}</p>

                {/* 已知過敏原快覽標籤（點擊即可直接展開數位醫療識別卡） */}
                {quickAllergens.length > 0 && (
                  <div
                    onClick={() => setShowMedicalID(true)}
                    title={t('open_med_id_tip')}
                    className="flex flex-wrap items-center gap-1.5 mb-3 cursor-pointer group"
                  >
                    <span className="text-[11px] font-bold text-slate-400 mr-0.5">
                      {t('allergen_tags_label')}
                    </span>
                    {quickAllergens.slice(0, 5).map((tag, i) => (
                      <span key={i} className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-600 border border-rose-200/80 group-hover:bg-rose-100 transition">
                        {tag}
                      </span>
                    ))}
                    {quickAllergens.length > 5 && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                        +{quickAllergens.length - 5}
                      </span>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 mt-1">
                  {currentBadges.map(b => (
                    <div key={b.id} title={t(b.labelKey)} className="w-9 h-9 text-lg bg-slate-50 rounded-full flex items-center justify-center border border-slate-200/80 shadow-sm hover:scale-110 transition cursor-help">
                      {b.icon}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* 首頁四項專屬功能：信箱、修改帳號資訊、醫療識別卡、設定 LINE */}
          <div className="grid grid-cols-2 gap-4 sm:gap-5 w-full">
            {/* 📬 信箱 */}
            <button
              type="button"
              onClick={() => setShowInbox(true)}
              className="relative bg-white hover:bg-slate-50/70 rounded-3xl p-6 sm:p-7 min-h-[160px] flex flex-col items-center justify-center gap-3.5 shadow-[0_4px_20px_rgba(15,23,42,0.04)] hover:shadow-[0_12px_28px_rgba(15,23,42,0.08)] border border-slate-100/90 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] group"
            >
              {unreadCount > 0 && (
                <span className="absolute top-4 right-4 min-w-[24px] h-6 px-2 rounded-full bg-rose-500 text-white text-xs font-extrabold flex items-center justify-center shadow-md">
                  {unreadCount}
                </span>
              )}
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center bg-amber-50 text-amber-600 ring-1 ring-amber-100 group-hover:scale-105 transition-transform duration-200">
                <Mail size={32} />
              </div>
              <span className="font-extrabold text-slate-800 text-base md:text-lg leading-snug text-center">
                {t('inbox')}
              </span>
            </button>

            {/* ⚙️ 修改帳號資訊 */}
            <button
              type="button"
              onClick={() => setView('profile')}
              className="bg-white hover:bg-slate-50/70 rounded-3xl p-6 sm:p-7 min-h-[160px] flex flex-col items-center justify-center gap-3.5 shadow-[0_4px_20px_rgba(15,23,42,0.04)] hover:shadow-[0_12px_28px_rgba(15,23,42,0.08)] border border-slate-100/90 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] group"
            >
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100 group-hover:scale-105 transition-transform duration-200">
                <Settings size={32} />
              </div>
              <span className="font-extrabold text-slate-800 text-base md:text-lg leading-snug text-center">
                {t('edit_account_info')}
              </span>
            </button>

            {/* 🪪 醫療識別卡 */}
            <button
              type="button"
              onClick={() => setShowMedicalID(true)}
              className="bg-white hover:bg-slate-50/70 rounded-3xl p-6 sm:p-7 min-h-[160px] flex flex-col items-center justify-center gap-3.5 shadow-[0_4px_20px_rgba(15,23,42,0.04)] hover:shadow-[0_12px_28px_rgba(15,23,42,0.08)] border border-slate-100/90 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] group"
            >
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center bg-rose-50 text-rose-600 ring-1 ring-rose-100 group-hover:scale-105 transition-transform duration-200">
                <CreditCard size={32} />
              </div>
              <span className="font-extrabold text-slate-800 text-base md:text-lg leading-snug text-center">
                {t('medical_id')}
              </span>
            </button>

            {/* 💚 設定 LINE */}
            <button
              type="button"
              onClick={() => setShowLineSettings(true)}
              className="bg-white hover:bg-slate-50/70 rounded-3xl p-6 sm:p-7 min-h-[160px] flex flex-col items-center justify-center gap-3.5 shadow-[0_4px_20px_rgba(15,23,42,0.04)] hover:shadow-[0_12px_28px_rgba(15,23,42,0.08)] border border-slate-100/90 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] group"
            >
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100 group-hover:scale-105 transition-transform duration-200">
                <MessageCircle size={32} />
              </div>
              <span className="font-extrabold text-slate-800 text-base md:text-lg leading-snug text-center">
                {t('line_settings_btn')}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* ================= 第二格：一般過敏功能 ================= */}
      {activeTab === 'allergy' && (
        <div className="w-full space-y-5">
          <div className="flex items-center gap-2.5 px-1">
            <div className={`w-9 h-9 rounded-xl ${tColor.lightBg} ${tColor.text} flex items-center justify-center border ${tColor.borderSoft}`}>
              <ShieldCheck size={20} />
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">{t('tab_allergy')}</h2>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-5 w-full">
            {allergyButtons.map(btn => (
              <button
                key={btn.id}
                onClick={() => setView(btn.id)}
                className="bg-white hover:bg-slate-50/70 rounded-3xl p-7 min-h-[180px] flex flex-col items-center justify-center gap-4 shadow-[0_4px_20px_rgba(15,23,42,0.04)] hover:shadow-[0_12px_28px_rgba(15,23,42,0.08)] border border-slate-100/90 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] group"
              >
                <div className={`w-16 h-16 rounded-2xl flex items-center justify-center ${btn.badgeStyle} group-hover:scale-105 transition-transform duration-200`}>
                  {btn.icon}
                </div>
                <div className="text-center">
                  <span className="font-extrabold text-slate-800 text-base md:text-lg leading-snug block">{btn.label}</span>
                  <ArSub k={btn.key} className="text-xs sm:text-sm font-medium text-slate-400 mt-1 block leading-snug" />
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ================= 第三格：緊急情況功能 ================= */}
      {activeTab === 'emergency' && (
        <div className="w-full max-w-2xl mx-auto space-y-6">
          <div className="flex items-center gap-2.5 px-1">
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-100">
              <AlertTriangle size={20} />
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">{t('tab_emergency')}</h2>
          </div>

          {/* 🚨 超大顆 SOS 緊急求救按鈕 */}
          <button
            type="button"
            onClick={() => setShowSosConfirm(true)}
            className="w-full py-10 sm:py-12 px-6 rounded-[2rem] bg-gradient-to-br from-rose-500 via-rose-600 to-red-700 hover:from-rose-500 hover:to-red-600 active:scale-[0.98] text-white shadow-[0_14px_38px_rgba(225,29,72,0.42)] border-2 border-rose-300/40 flex flex-col items-center justify-center gap-4 transition-all duration-200 hover:-translate-y-0.5 group"
          >
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-white/20 ring-8 ring-white/15 flex items-center justify-center shadow-inner group-hover:scale-105 transition-transform duration-200">
              <AlertTriangle size={54} className="drop-shadow-md" />
            </div>
            <div className="text-center">
              <span className="block text-2xl sm:text-3xl font-black tracking-wide drop-shadow-sm">
                {t('btn_sos')}
              </span>
              <span className="block text-xs sm:text-sm font-semibold text-rose-100 mt-1.5 max-w-md mx-auto">
                {t('sos_hero_hint')}
              </span>
            </div>
          </button>

          {/* 🩺 緊急處置卡片 */}
          <button
            type="button"
            onClick={() => setView('f7')}
            className="w-full bg-white hover:bg-slate-50/70 rounded-3xl p-6 sm:p-7 flex items-center gap-5 shadow-[0_4px_20px_rgba(15,23,42,0.04)] hover:shadow-[0_12px_28px_rgba(15,23,42,0.08)] border border-slate-100/90 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] text-left group"
          >
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center bg-rose-50 text-rose-600 ring-1 ring-rose-100 shrink-0 group-hover:scale-105 transition-transform duration-200">
              <HeartPulse size={34} />
            </div>
            <div className="flex-1 min-w-0">
              <span className="font-extrabold text-slate-800 text-lg sm:text-xl leading-snug block">
                {t('menu_f7')}
              </span>
              <span className="text-xs sm:text-sm text-slate-500 mt-1 block leading-relaxed">
                {t('f7_desc')}
              </span>
            </div>
          </button>
        </div>
      )}

      {/* ================= 第四格：異位性皮膚炎功能 ================= */}
      {activeTab === 'atopic' && (
        <div className="w-full space-y-5">
          <div className="flex items-center gap-2.5 px-1">
            <div className="w-9 h-9 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center border border-violet-100">
              <HeartPulse size={20} />
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">{t('tab_atopic')}</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 w-full">
            {/* 1. 行程足跡與誘因追蹤（全新獨立模組） */}
            <button
              type="button"
              onClick={() => setView('ad_footprint')}
              className="bg-white hover:bg-slate-50/70 rounded-3xl p-6 sm:p-7 flex items-start gap-4 shadow-[0_4px_20px_rgba(15,23,42,0.04)] hover:shadow-[0_12px_28px_rgba(15,23,42,0.08)] border border-slate-100/90 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] text-left group"
            >
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center bg-teal-50 text-teal-600 ring-1 ring-teal-100 shrink-0 group-hover:scale-105 transition-transform duration-200">
                <Navigation size={32} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200/80">
                    01
                  </span>
                  <span className="font-extrabold text-slate-800 text-lg leading-snug">
                    {t('ad_m1_title')}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed">
                  {t('ad_m1_desc')}
                </p>
              </div>
            </button>

            {/* 2. 發作快照與症狀日誌 */}
            <button
              type="button"
              onClick={() => setView('ad_flare')}
              className="bg-white hover:bg-slate-50/70 rounded-3xl p-6 sm:p-7 flex items-start gap-4 shadow-[0_4px_20px_rgba(15,23,42,0.04)] hover:shadow-[0_12px_28px_rgba(15,23,42,0.08)] border border-slate-100/90 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] text-left group"
            >
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center bg-rose-50 text-rose-600 ring-1 ring-rose-100 shrink-0 group-hover:scale-105 transition-transform duration-200">
                <Camera size={32} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200/80">
                    02
                  </span>
                  <span className="font-extrabold text-slate-800 text-lg leading-snug">
                    {t('ad_m2_title')}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed">
                  {t('ad_m2_desc')}
                </p>
              </div>
            </button>

            {/* 3. Po-SCORAD、用藥與處置追蹤 */}
            <button
              type="button"
              onClick={() => setView('ad_poscorad')}
              className="bg-white hover:bg-slate-50/70 rounded-3xl p-6 sm:p-7 flex items-start gap-4 shadow-[0_4px_20px_rgba(15,23,42,0.04)] hover:shadow-[0_12px_28px_rgba(15,23,42,0.08)] border border-slate-100/90 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] text-left group"
            >
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center bg-violet-50 text-violet-600 ring-1 ring-violet-100 shrink-0 group-hover:scale-105 transition-transform duration-200">
                <Pill size={32} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-violet-50 text-violet-700 border border-violet-200/80">
                    03
                  </span>
                  <span className="font-extrabold text-slate-800 text-lg leading-snug">
                    {t('ad_m3_title')}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed">
                  {t('ad_m3_desc')}
                </p>
              </div>
            </button>

            {/* 5. 環境守護與塵蟎日曆 */}
            <button
              type="button"
              onClick={() => setView('ad_env')}
              className="bg-white hover:bg-slate-50/70 rounded-3xl p-6 sm:p-7 flex items-start gap-4 shadow-[0_4px_20px_rgba(15,23,42,0.04)] hover:shadow-[0_12px_28px_rgba(15,23,42,0.08)] border border-slate-100/90 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] text-left group"
            >
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center bg-sky-50 text-sky-600 ring-1 ring-sky-100 shrink-0 group-hover:scale-105 transition-transform duration-200">
                <Wind size={32} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200/80">
                    05
                  </span>
                  <span className="font-extrabold text-slate-800 text-lg leading-snug">
                    {t('ad_m5_title')}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed">
                  {t('ad_m5_desc')}
                </p>
              </div>
            </button>

            {/* 6. 關鍵因子分析與趨勢預測（全新獨立模組） */}
            <button
              type="button"
              onClick={() => setView('ad_insights')}
              className="sm:col-span-2 bg-white hover:bg-slate-50/70 rounded-3xl p-6 sm:p-7 flex items-start gap-4 shadow-[0_4px_20px_rgba(15,23,42,0.04)] hover:shadow-[0_12px_28px_rgba(15,23,42,0.08)] border border-slate-100/90 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] text-left group"
            >
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100 shrink-0 group-hover:scale-105 transition-transform duration-200">
                <TrendingUp size={32} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/80">
                    06
                  </span>
                  <span className="font-extrabold text-slate-800 text-lg leading-snug">
                    {t('ad_m6_title')}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed">
                  {t('ad_m6_desc')}
                </p>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* ================= 第五格：遊戲及衛教 ================= */}
      {activeTab === 'play_edu' && (
        <div className="w-full space-y-5">
          <div className="flex items-center gap-2.5 px-1">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100">
              <Gamepad2 size={20} />
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">{t('tab_play_edu')}</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 w-full">
            {/* 原本的遊戲中心（含 AI 顧問、過敏原生存戰、防敏知識問答） */}
            <button
              type="button"
              onClick={() => setView('f3')}
              className="bg-white hover:bg-slate-50/70 rounded-3xl p-6 sm:p-7 flex items-start gap-4 shadow-[0_4px_20px_rgba(15,23,42,0.04)] hover:shadow-[0_12px_28px_rgba(15,23,42,0.08)] border border-slate-100/90 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] text-left group"
            >
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100 shrink-0 group-hover:scale-105 transition-transform duration-200">
                <Gamepad2 size={32} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-extrabold text-slate-800 text-lg leading-snug">
                    {t('menu_f3')}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed">
                  {t('game_center_card_desc')}
                </p>
              </div>
            </button>

            {/* 4. 遊戲化記錄與親子任務（全新獨立模組） */}
            <button
              type="button"
              onClick={() => setView('ad_quests')}
              className="bg-white hover:bg-slate-50/70 rounded-3xl p-6 sm:p-7 flex items-start gap-4 shadow-[0_4px_20px_rgba(15,23,42,0.04)] hover:shadow-[0_12px_28px_rgba(15,23,42,0.08)] border border-slate-100/90 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] text-left group"
            >
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center bg-amber-50 text-amber-600 ring-1 ring-amber-100 shrink-0 group-hover:scale-105 transition-transform duration-200">
                <Trophy size={32} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200/80">
                    04
                  </span>
                  <span className="font-extrabold text-slate-800 text-lg leading-snug">
                    {t('ad_m4_title')}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed">
                  {t('ad_m4_desc')}
                </p>
              </div>
            </button>

            {/* 7. AI 衛教與友善醫師地圖（全新獨立模組） */}
            <button
              type="button"
              onClick={() => setView('ad_edu')}
              className="sm:col-span-2 bg-white hover:bg-slate-50/70 rounded-3xl p-6 sm:p-7 flex items-start gap-4 shadow-[0_4px_20px_rgba(15,23,42,0.04)] hover:shadow-[0_12px_28px_rgba(15,23,42,0.08)] border border-slate-100/90 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] text-left group"
            >
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center bg-sky-50 text-sky-600 ring-1 ring-sky-100 shrink-0 group-hover:scale-105 transition-transform duration-200">
                <BookOpen size={32} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200/80">
                    NEW
                  </span>
                  <span className="font-extrabold text-slate-800 text-lg leading-snug">
                    {t('ad_m7_title')}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed">
                  {t('ad_m7_desc')}
                </p>
              </div>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const F2ImageRecView = () => {
  const { t, setView, profile, lang, showToast, addExp, handleSendToLine, baseUser, appUser, db, appId } = useAppContext();
  const onBack = () => { stopCamera(); setView('dashboard'); };
  const [imageSrc, setImageSrc] = useState(null);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isScanningBarcode, setIsScanningBarcode] = useState(false);
  const [result, setResult] = useState(null);
  const [generatedImage, setGeneratedImage] = useState(null);
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [showFallbackChart, setShowFallbackChart] = useState(false);
  const [detectedType, setDetectedType] = useState(null);

  // 歷史掃描紀錄狀態
  const [scanHistory, setScanHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyFilter, setHistoryFilter] = useState('all'); // 'all' | 'safe' | 'risk'
  const [historySearch, setHistorySearch] = useState('');
  const [activeHistoryId, setActiveHistoryId] = useState(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [isClearingHistory, setIsClearingHistory] = useState(false);

  const fileInputRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const resultSectionRef = useRef(null);
  const [cameraMode, setCameraMode] = useState(null);
  const [streamSignal, setStreamSignal] = useState(0);

  const isZh = lang.startsWith('zh');
  const isEn = lang === 'en-US';
  const hText = {
    title: isZh ? '歷史掃描紀錄' : 'Scan History',
    searchPlaceholder: isZh ? '搜尋品名、條碼或過敏原...' : 'Search product, barcode, or allergen...',
    all: isZh ? '全部' : 'All',
    safe: isZh ? '安全' : 'Safe',
    risk: isZh ? '警示' : 'Risk',
    clearAll: isZh ? '清空紀錄' : 'Clear All',
    empty: isZh ? '尚無掃描紀錄，完成第一次成分快篩後將自動保存於此。' : 'No scan records yet. Completed screenings will be saved here automatically.',
    noMatch: isZh ? '查無符合條件的紀錄' : 'No matching records found',
    tagPhoto: isZh ? '拍照辨識' : 'Photo',
    tagBarcode: isZh ? '條碼掃描' : 'Barcode',
    tagText: isZh ? '品名快篩' : 'Search',
    badgeSafe: isZh ? '安全通過' : 'Safe',
    badgeRisk: isZh ? '檢出風險' : 'Risk Alert',
    viewReport: isZh ? '查看報告' : 'View',
    deleted: isZh ? '已刪除此筆掃描紀錄' : 'Scan record deleted',
    cleared: isZh ? '已清空所有掃描紀錄' : 'Scan history cleared',
    loadedHistory: isZh ? '已載入歷史分析報告' : 'Loaded saved report',
    confirmClearTitle: isZh ? '確認清空所有掃描紀錄？' : 'Clear all scan history?',
    confirmClearDesc: isZh ? '清空後將無法復原，您可以隨時重新掃描商品建立新紀錄。' : 'This cannot be undone. You can always scan items again anytime.',
    confirmClearBtn: isZh ? '確認清空' : 'Clear All'
  };

  // 壓縮縮圖供雲端紀錄保存，避免超出 Firestore 文件大小上限
  const createThumbnail = (dataUrl, maxDim = 180) => new Promise((resolve) => {
    if (!dataUrl) return resolve(null);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.55));
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });

  // 載入使用者的歷史掃描紀錄
  useEffect(() => {
    if (!baseUser || !appUser) return;
    let mounted = true;
    setLoadingHistory(true);
    getDocs(query(collection(db, 'artifacts', appId, 'public', 'data', 'scan_history')))
      .then((snap) => {
        if (!mounted) return;
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((d) => d.username === appUser)
          .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        setScanHistory(list);
      })
      .catch(() => {})
      .finally(() => { if (mounted) setLoadingHistory(false); });
    return () => { mounted = false; };
  }, [baseUser, appUser, db, appId]);

  const stopCamera = () => {
    if (streamRef.current) { streamRef.current.getTracks().forEach(track => track.stop()); streamRef.current = null; }
    setStreamSignal(Date.now()); setCameraMode(null);
  };

  useEffect(() => { return () => stopCamera(); }, []);

  const startCamera = async (mode) => {
    setCameraMode(mode); setImageSrc(null); setResult(null); setGeneratedImage(null); setShowFallbackChart(false); setBarcodeInput(''); setDetectedType(null); setActiveHistoryId(null);
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = mediaStream; setStreamSignal(Date.now()); 
    } catch (err) {
      showToast(t('toast_camera_error') || 'Camera access failed', 'error'); setCameraMode(null);
    }
  };

  useEffect(() => {
    if (cameraMode && videoRef.current && streamRef.current) videoRef.current.srcObject = streamRef.current;
  }, [cameraMode, streamSignal]);

  const capturePhoto = async () => {
    if (!videoRef.current || !canvasRef.current || !streamRef.current) return;
    const video = videoRef.current; const canvas = canvasRef.current;
    canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d'); ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const imageUrl = canvas.toDataURL('image/jpeg', 0.8); 

    const currentMode = cameraMode; stopCamera(); 

    if (currentMode === 'barcode') {
      setIsScanningBarcode(true); let detectedBarcode = null;
      try {
        if ('BarcodeDetector' in window) {
          const barcodeDetector = new window.BarcodeDetector(); const img = new Image(); img.src = imageUrl;
          await new Promise((resolve) => { img.onload = resolve; });
          const barcodes = await barcodeDetector.detect(img);
          if (barcodes.length > 0) detectedBarcode = barcodes[0].rawValue;
        }
      } catch (err) {}

      if (!detectedBarcode) {
        try {
          const b64Clean = imageUrl.split(',')[1];
          const ocrPrompt = "Please carefully read and extract the barcode number (usually 8 to 13 continuous digits) from this image. Return ONLY the digits without any spaces or words. If no barcode is clearly visible, return the exact word 'NONE'.";
          const ocrResult = await callGeminiImage(ocrPrompt, b64Clean);
          const cleanedResult = ocrResult.replace(/\D/g, ''); 
          if (cleanedResult.length >= 7) detectedBarcode = cleanedResult;
        } catch (e) {}
      }

      if (detectedBarcode) {
        setBarcodeInput(detectedBarcode); setIsScanningBarcode(false); startAutoAnalysis(null, detectedBarcode);
      } else {
        setTimeout(() => { setIsScanningBarcode(false); showToast(lang === 'zh-TW' || lang === 'zh-CN' ? '⚠️ 鏡頭對焦模糊。建議您使用「手動輸入」直接搜尋產品名稱！' : '⚠️ Camera out of focus. Please use manual input to search by product name.', 'error'); }, 1000);
      }
    } else {
      setImageSrc(imageUrl); startAutoAnalysis(imageUrl, null);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      const imageUrl = URL.createObjectURL(file); setImageSrc(imageUrl); setBarcodeInput('');
      const reader = new FileReader();
      reader.onload = (event) => startAutoAnalysis(event.target.result, null);
      reader.readAsDataURL(file);
    }
  };

  const handleBarcodeSubmit = (e) => {
    e.preventDefault(); if (!barcodeInput.trim()) return;
    setImageSrc(null); startAutoAnalysis(null, barcodeInput);
  };

  const startAutoAnalysis = async (base64Data, barcodeText) => {
    setIsAnalyzing(true); setResult(null); setGeneratedImage(null); setShowFallbackChart(false); setActiveHistoryId(null);
    let taskDescription = '';
    let scanSource = 'photo';
    let presetProductName = '';

    if (base64Data) {
      scanSource = 'photo';
      taskDescription = '請分析圖片中的食品或化妝品成分表。';
    } else if (barcodeText) {
      const cleanInput = barcodeText.trim();
      const isNumericBarcode = /^\d{7,14}$/.test(cleanInput);
      if (isNumericBarcode) {
        scanSource = 'barcode';
        try {
          const offRes = await fetch(`https://world.openfoodfacts.org/api/v0/product/${cleanInput}.json`);
          const offData = await offRes.json();
          if (offData.status === 1 && offData.product) {
            const productName = offData.product.product_name || '未知產品';
            presetProductName = offData.product.product_name || '';
            const ingredients = offData.product.ingredients_text || '未提供詳細成分';
            taskDescription = `這是從全球食品庫查到的真實產品資訊：\n名稱：${productName}\n成分：${ingredients}。\n請基於此進行過敏分析。`;
          } else {
            showToast(lang.startsWith('zh') ? '全球食品庫查無此條碼，請直接輸入產品名稱' : 'Barcode not found in database. Please enter product name.', 'error');
            setIsAnalyzing(false); return;
          }
        } catch (error) {
          showToast(lang.startsWith('zh') ? '條碼資料庫連線失敗' : 'Database connection failed', 'error');
          setIsAnalyzing(false); return;
        }
      } else {
        scanSource = 'text';
        presetProductName = cleanInput;
        taskDescription = `請分析「${cleanInput}」這個常見食品或產品，並依據其通常成分進行過敏分析。`;
      }
    }

    const suspected = profile?.suspectedAllergy ? `(Suspected: ${profile.suspectedAllergy})` : '';
    const userAllergies = `Known: Air[${profile?.airAllergy?.join(',')}], Food[${profile?.foodAllergy?.join(',')}], Cosmetic[${profile?.cosmeticAllergy?.join(',')}]. ${suspected}. Custom: ${profile?.customFoodAllergy}, ${profile?.customAirAllergy}, ${profile?.customCosmeticAllergy}. Atopic Dermatitis: ${profile?.atopicDermatitis}`;

    const prompt = `You are a professional allergy advisor.
    User profile: ${userAllergies}.
    Task: ${taskDescription}
    Determine if it is safe and list potential allergens. Strict language: ${lang}.
    Determine if the image/product is "menu", "food", or "cosmetics".
    CRITICAL: MUST add "product_name" (short, clear product or dish name in ${lang}) and "ingredients_english" (array of raw ingredients in pure English e.g., ["Raw Potato", "Fresh Shrimp"]).
    Return ONLY JSON:
    { "product_name": "Product or Dish Name", "type": "food", "safe": boolean, "allergens": ["Allergen 1"], "ingredients_english": ["Raw Potato"], "desc": "Short warning/safe title", "full_analysis": "Detailed analysis" }`;

    try {
      let resText;
      if (base64Data) {
        const b64Clean = base64Data.split(',')[1];
        resText = await callGeminiImage(prompt, b64Clean);
      } else {
        resText = await callGemini(prompt, "Return JSON only");
      }
      const data = JSON.parse(cleanJSON(resText));
      setDetectedType(data.type || 'none');
      setResult(data);
      addExp(10);

      // 自動將此次掃描紀錄保存至 Firestore 歷史掃描紀錄
      if (baseUser && appUser) {
        try {
          const thumb = base64Data ? await createThumbnail(base64Data, 180) : null;
          const recordTitle = (data.product_name && data.product_name.trim())
            || presetProductName
            || (barcodeText ? barcodeText.trim() : '')
            || data.desc
            || (isZh ? '成分掃描項目' : 'Scanned Item');

          const newRecord = {
            username: appUser,
            title: recordTitle,
            source: scanSource,
            barcode: scanSource === 'barcode' ? barcodeText.trim() : '',
            type: data.type || 'food',
            safe: Boolean(data.safe),
            allergens: Array.isArray(data.allergens) ? data.allergens : [],
            ingredients_english: Array.isArray(data.ingredients_english) ? data.ingredients_english : [],
            desc: data.desc || '',
            full_analysis: data.full_analysis || '',
            thumbnail: thumb,
            timestamp: Date.now()
          };
          const docRef = await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'scan_history'), newRecord);
          setScanHistory((prev) => [{ id: docRef.id, ...newRecord }, ...prev]);
          setActiveHistoryId(docRef.id);
        } catch (saveErr) {
          console.warn('保存掃描紀錄失敗:', saveErr);
        }
      }
    } catch (e) {
      showToast(e.message || 'Analysis failed', 'error');
      setResult({ safe: false, allergens: [t('unknown_allergen')], ingredients_english: ['Unknown Food'], desc: t('warning_result'), full_analysis: e.message || 'Failed to get AI response.' });
    }
    setIsAnalyzing(false);
  };

  // 點擊歷史紀錄：直接還原當時的完整分析報告
  const handleSelectHistory = (rec) => {
    setActiveHistoryId(rec.id);
    setImageSrc(rec.thumbnail || null);
    setBarcodeInput(rec.barcode || '');
    setDetectedType(rec.type || 'food');
    setGeneratedImage(null);
    setShowFallbackChart(false);
    setResult({
      product_name: rec.title,
      type: rec.type,
      safe: rec.safe,
      allergens: rec.allergens || [],
      ingredients_english: rec.ingredients_english || [],
      desc: rec.desc || (rec.safe ? t('safe_result') : t('warning_result')),
      full_analysis: rec.full_analysis || ''
    });
    showToast(hText.loadedHistory);
    setTimeout(() => {
      resultSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  const handleDeleteHistoryItem = async (id, e) => {
    e.stopPropagation();
    try {
      await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'scan_history', id));
      setScanHistory((prev) => prev.filter((item) => item.id !== id));
      if (activeHistoryId === id) setActiveHistoryId(null);
      showToast(hText.deleted);
    } catch (err) {
      showToast(isZh ? '刪除失敗，請重試' : 'Failed to delete', 'error');
    }
  };

  const handleClearAllHistory = async () => {
    setIsClearingHistory(true);
    try {
      await Promise.all(
        scanHistory.map((item) => deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'scan_history', item.id)))
      );
      setScanHistory([]);
      setActiveHistoryId(null);
      setShowClearConfirm(false);
      showToast(hText.cleared);
    } catch (err) {
      showToast(isZh ? '清空失敗，請重試' : 'Failed to clear history', 'error');
    }
    setIsClearingHistory(false);
  };

  const handleGenerateImage = async () => {
    if (!result) return;
    if (result.allergens && (result.allergens.includes(t('unknown_allergen')) || result.allergens.includes('Unknown'))) {
      showToast('Analysis failed. Cannot generate image.', 'error'); return;
    }
    setIsGeneratingImage(true); setShowFallbackChart(false);
    const ingredients = result.ingredients_english && result.ingredients_english.length > 0 ? result.ingredients_english.join(', ') : 'fresh healthy food components';
    const imgUrl = await callImageGeneration(ingredients);
    if (imgUrl) setGeneratedImage(imgUrl);
    else { showToast(t('toast_img_gen_failed'), 'error'); setShowFallbackChart(true); }
    setIsGeneratingImage(false);
  };

  let fallbackRadarData = [];
  if (result?.allergens && result.allergens.length > 0) {
    fallbackRadarData = result.allergens.map(a => ({ subject: a, A: Math.floor(Math.random() * 50) + 50, fullMark: 100 }));
    if (fallbackRadarData.length === 1) { fallbackRadarData.push({ subject: 'Cross Reactivity', A: 40, fullMark: 100 }); fallbackRadarData.push({ subject: 'Additives', A: 30, fullMark: 100 }); } 
    else if (fallbackRadarData.length === 2) { fallbackRadarData.push({ subject: 'Other Risks', A: 20, fullMark: 100 }); }
  } else {
    fallbackRadarData = [ { subject: 'Overall Risk', A: 10, fullMark: 100 }, { subject: 'Additives', A: 5, fullMark: 100 }, { subject: 'Allergy Potential', A: 0, fullMark: 100 } ];
  }

  // 篩選後的歷史清單與統計
  const safeCount = scanHistory.filter((r) => r.safe).length;
  const riskCount = scanHistory.filter((r) => !r.safe).length;
  const filteredHistory = scanHistory.filter((rec) => {
    if (historyFilter === 'safe' && !rec.safe) return false;
    if (historyFilter === 'risk' && rec.safe) return false;
    if (historySearch.trim()) {
      const q = historySearch.trim().toLowerCase();
      const hay = `${rec.title || ''} ${rec.barcode || ''} ${(rec.allergens || []).join(' ')} ${rec.desc || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const getSourceLabel = (src) => {
    if (src === 'barcode') return hText.tagBarcode;
    if (src === 'text') return hText.tagText;
    return hText.tagPhoto;
  };

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 relative">
      {/* 清空歷史紀錄自訂確認彈窗 */}
      {showClearConfirm && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-sm p-6 shadow-2xl border border-rose-100 text-center animate-[fadeIn_0.2s_ease-out]">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 border border-rose-100 flex items-center justify-center mx-auto mb-3">
              <Trash2 size={24} />
            </div>
            <h3 className="text-lg font-extrabold text-slate-900">{hText.confirmClearTitle}</h3>
            <p className="text-xs text-slate-500 mt-2.5 mb-5 leading-relaxed">{hText.confirmClearDesc}</p>
            <div className="flex gap-3">
              <button
                type="button"
                disabled={isClearingHistory}
                onClick={() => setShowClearConfirm(false)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition disabled:opacity-50"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                disabled={isClearingHistory}
                onClick={handleClearAllHistory}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl shadow-sm transition disabled:opacity-50"
              >
                {isClearingHistory ? '...' : hText.confirmClearBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 flex items-center gap-3 mb-6">
        <button onClick={onBack} className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition shrink-0">
          <ChevronLeft size={22} />
        </button>
        <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
          <ScanLine size={22} />
        </div>
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 leading-tight">{t('ai_passport')}</h2>
          <ArSub k="ai_passport" className="text-xs font-medium text-slate-400 mt-0.5 block text-left" />
        </div>
      </div>

      <input type="file" accept="image/*" ref={fileInputRef} onChange={handleFileChange} className="hidden" />

      <div className="bg-white p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 mb-6">
        <div className="mb-4">
          <h3 className="font-bold text-slate-800 flex items-center gap-2"><ImageIcon size={20} className="text-blue-500" /> {t('take_photo')} / {t('upload_photo')}</h3>
          <ArSub k="f2_photo_section" className="text-xs text-slate-400 font-normal mt-0.5 block text-left" />
        </div>
        <div className="grid grid-cols-2 gap-4 mb-6">
          <button onClick={() => startCamera('food')} className="flex flex-col items-center justify-center p-5 bg-slate-50/80 rounded-2xl border border-slate-200/80 active:scale-95 transition hover:bg-blue-50/70 hover:border-blue-200"><Camera size={34} className="text-blue-500 mb-2" /><span className="font-bold text-slate-700 text-sm">{t('take_photo')}</span></button>
          <button onClick={() => fileInputRef.current?.click()} className="flex flex-col items-center justify-center p-5 bg-slate-50/80 rounded-2xl border border-slate-200/80 active:scale-95 transition hover:bg-indigo-50/70 hover:border-indigo-200"><Upload size={34} className="text-indigo-500 mb-2" /><span className="font-bold text-slate-700 text-sm">{t('upload_photo')}</span></button>
        </div>
        <div className="relative flex items-center justify-center mb-6"><div className="border-t border-slate-200 absolute w-full"></div><span className="bg-white px-4 text-xs font-bold text-slate-400 relative z-10">OR</span></div>
        <div className="mb-4">
          <h3 className="font-bold text-slate-800 flex items-center gap-2"><Barcode size={20} className="text-teal-500" /> {t('barcode_query')}</h3>
          <ArSub k="barcode_query" className="text-xs text-slate-400 font-normal mt-0.5 block text-left" />
        </div>
        <div className="flex flex-col gap-3">
          <button onClick={() => startCamera('barcode')} className="w-full flex items-center justify-center p-4 bg-teal-50 text-teal-700 rounded-2xl border border-teal-200/80 font-bold active:scale-95 transition hover:bg-teal-100/80"><ScanLine size={22} className="mr-2" />{t('take_barcode_photo')}</button>
          <div className="relative flex items-center justify-center my-1"><span className="bg-white px-2 text-xs font-bold text-slate-400">{t('or_manual_input')}</span></div>
          <form onSubmit={handleBarcodeSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none"><Barcode size={20} className="text-slate-400" /></div>
              <input type="text" value={barcodeInput} onChange={(e) => setBarcodeInput(e.target.value)} placeholder={t('barcode_input_placeholder')} className="w-full pl-11 pr-3 py-3 bg-slate-50/80 focus:bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none transition text-sm font-medium" />
            </div>
            <button type="submit" disabled={isAnalyzing || isScanningBarcode} className="bg-teal-600 hover:bg-teal-700 text-white px-5 py-3 rounded-xl font-bold shadow-sm transition disabled:opacity-50"><Search size={20} /></button>
          </form>
        </div>
      </div>

      {cameraMode && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col animate-[fadeIn_0.2s_ease-out]">
          <div className="flex justify-between items-center p-4 bg-gradient-to-b from-black/80 to-transparent absolute top-0 w-full z-10">
            <button onClick={stopCamera} className="text-white bg-gray-800/80 p-2 rounded-full hover:bg-gray-700 transition"><ChevronLeft size={24} /></button>
            <span className="text-white font-bold tracking-wider drop-shadow-md">{cameraMode === 'barcode' ? t('take_barcode_photo') : t('take_photo')}</span>
            <div className="w-10"></div>
          </div>
          <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover"></video>
          <canvas ref={canvasRef} className="hidden"></canvas>
          {cameraMode === 'barcode' && (
            <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 border-2 border-teal-500 w-3/4 h-48 shadow-[0_0_0_9999px_rgba(0,0,0,0.6)] flex items-center justify-center">
               <div className="w-full h-0.5 bg-teal-400 shadow-[0_0_8px_2px_rgba(45,212,191,0.8)] animate-[pulse_1s_ease-in-out_infinite] absolute"></div>
            </div>
          )}
          <div className="absolute bottom-0 w-full p-8 flex justify-center bg-gradient-to-t from-black/80 to-transparent pb-safe">
            <button onClick={capturePhoto} className="w-20 h-20 bg-white rounded-full border-4 border-gray-300 shadow-2xl active:scale-95 transition flex items-center justify-center hover:bg-gray-100"><Camera size={32} className="text-gray-800" /></button>
          </div>
        </div>
      )}

      {isScanningBarcode && (
        <div className="flex flex-col items-center justify-center p-8 bg-white rounded-3xl shadow-sm border border-slate-100 mb-6">
          <ScanLine size={48} className="text-teal-500 animate-[bounce_1s_ease-in-out_infinite] mb-4" />
          <p className="text-slate-600 font-bold">{t('scanning_barcode')}</p>
        </div>
      )}

      <div ref={resultSectionRef}>
        {imageSrc && !isScanningBarcode && (
          <div className="bg-white p-3 rounded-3xl shadow-sm border border-slate-100 mb-6">
            <img src={imageSrc} alt="Uploaded" className="w-full h-56 object-cover rounded-2xl" />
          </div>
        )}

        {barcodeInput && !imageSrc && !isScanningBarcode && (
          <div className="bg-teal-50 p-4 rounded-3xl border border-teal-100 mb-6 flex flex-col items-center justify-center">
             <Barcode size={48} className="text-teal-500 mb-2 opacity-60" />
             <p className="text-teal-800 font-bold text-lg tracking-widest">{barcodeInput}</p>
          </div>
        )}

        {isAnalyzing && (
          <div className="flex flex-col items-center justify-center p-8 bg-white rounded-3xl shadow-sm border border-slate-100 mb-6">
            <div className="w-12 h-12 border-4 border-blue-100 border-t-blue-600 rounded-full animate-spin mb-4"></div>
            <p className="text-slate-600 font-bold">{t('analyzing')}</p>
          </div>
        )}

        {result && !isAnalyzing && !isScanningBarcode && (
          <div className="bg-white rounded-3xl shadow-[0_8px_28px_rgba(15,23,42,0.06)] border border-slate-100 overflow-hidden animate-[fadeIn_0.5s_ease-out] mb-6">
            <div className={`p-4 sm:p-5 ${result.safe ? 'bg-emerald-500' : 'bg-rose-500'} text-white flex items-center justify-between gap-2`}>
              <div className="flex items-center min-w-0">
                {result.safe ? <CheckCircle size={26} className="mr-2.5 shrink-0" /> : <AlertCircle size={26} className="mr-2.5 shrink-0" />}
                <div className="min-w-0">
                  {result.product_name && (
                    <div className="text-xs font-bold text-white/85 truncate">{result.product_name}</div>
                  )}
                  <h3 className="font-bold text-lg leading-snug">{result.safe ? t('safe_result') : result.desc}</h3>
                </div>
              </div>
            </div>
            <div className="p-5 sm:p-6">
              {!result.safe && result.allergens && result.allergens.length > 0 && (
                <>
                  <p className="text-sm text-slate-500 mb-2 font-bold">{t('suspectedLabel')}</p>
                  <div className="flex flex-wrap gap-2 mb-4">
                    {result.allergens.map((allergen, idx) => (
                      <span key={idx} className="bg-rose-50 text-rose-700 px-3 py-1 rounded-full font-bold text-sm border border-rose-200">
                        {allergen}
                      </span>
                    ))}
                  </div>
                </>
              )}

              {result.full_analysis && (
                <div className={`mb-6 p-4 rounded-2xl border text-sm leading-relaxed whitespace-pre-wrap ${result.safe ? 'bg-emerald-50/70 border-emerald-100 text-emerald-950' : 'bg-rose-50/70 border-rose-100 text-rose-950'}`}>
                  {result.full_analysis}
                </div>
              )}

              {detectedType === 'food' && result.ingredients_english && result.ingredients_english.length > 0 && (
                <div className="mb-6 bg-slate-50/80 p-5 rounded-2xl border border-slate-200/70">
                  <div className="border-b border-slate-200 pb-2 mb-4">
                    <h4 className="font-bold text-slate-800 flex items-center gap-2">📊 {t('f2_panel_title')}</h4>
                    <ArSub k="breakdown_title" className="text-xs text-slate-400 font-normal mt-0.5 block text-left" />
                  </div>
                  <p className="text-xs text-slate-500 font-bold mb-3">🧩 {t('f2_detected_ing')}</p>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-6">
                    {result.ingredients_english.map((ing, idx) => (
                      <div key={idx} className="bg-white border border-indigo-100 text-indigo-700 font-medium py-2 px-3 rounded-xl text-center shadow-sm text-sm">{ing}</div>
                    ))}
                  </div>

                  {!generatedImage && !showFallbackChart && (
                    <button onClick={handleGenerateImage} disabled={isGeneratingImage} className="w-full flex items-center justify-center py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-sm transition gap-2 disabled:opacity-50">
                      {isGeneratingImage ? <span className="animate-pulse">{t('drawing_image')}</span> : `🎨 ${t('generate_breakdown')}`}
                    </button>
                  )}

                  {generatedImage && !showFallbackChart && (
                    <div className="mt-4 animate-[fadeIn_0.5s_ease-out]">
                       <img src={generatedImage} alt="Breakdown" className="w-full rounded-2xl shadow-sm border border-slate-200 object-cover" />
                    </div>
                  )}

                  {showFallbackChart && fallbackRadarData.length > 0 && (
                    <div className="mt-4 animate-[fadeIn_0.5s_ease-out]">
                       <p className="text-xs text-slate-500 font-bold mb-3">🕸️ {t('fallback_radar_title')}</p>
                       <div className="h-48 w-full bg-white rounded-2xl border border-slate-200">
                         <ResponsiveContainer width="100%" height="100%">
                           <RadarChart cx="50%" cy="50%" outerRadius="80%" data={fallbackRadarData}>
                             <PolarGrid />
                             <PolarAngleAxis dataKey="subject" tick={{ fill: '#475569', fontSize: 10, fontWeight: 'bold' }} />
                             <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} />
                             <Radar name="Analysis" dataKey="A" stroke={result.safe ? "#10b981" : "#f43f5e"} fill={result.safe ? "#10b981" : "#f43f5e"} fillOpacity={0.5} />
                           </RadarChart>
                         </ResponsiveContainer>
                       </div>
                    </div>
                  )}
                </div>
              )}

              <button onClick={() => handleSendToLine(`🕵️‍♂️ 異起舒膚｜DermaCare AI 成分分析報告：\n\n${result.product_name ? `📦 ${result.product_name}\n` : ''}${result.desc}\n\n${result.full_analysis}`)} className="w-full flex items-center justify-center py-3.5 bg-[#06C755] hover:bg-[#05b34c] text-white rounded-2xl font-bold shadow-sm active:scale-95 transition mt-4">
                <Share2 size={20} className="mr-2" />
                {t('send_to_line')}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 🕒 歷史掃描紀錄卡片（支援搜尋、安全／警示篩選、點擊重開報告與刪除） */}
      <div className="bg-white p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
              <Clock size={19} />
            </div>
            <div>
              <h3 className="font-extrabold text-lg text-slate-900 leading-tight flex items-center gap-2">
                {hText.title}
                <span className="text-xs font-bold bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">
                  {scanHistory.length}
                </span>
              </h3>
            </div>
          </div>

          {scanHistory.length > 0 && (
            <button
              type="button"
              onClick={() => setShowClearConfirm(true)}
              className="text-xs font-bold text-rose-600 hover:bg-rose-100 bg-rose-50 border border-rose-200 px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition"
            >
              <Trash2 size={14} /> {hText.clearAll}
            </button>
          )}
        </div>

        {/* 搜尋框與安全／警示篩選標籤 */}
        {scanHistory.length > 0 && (
          <div className="flex flex-col sm:flex-row gap-3 mb-4">
            <div className="relative flex-1">
              <Search size={16} className="text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder={hText.searchPlaceholder}
                className="w-full pl-9 pr-8 py-2.5 bg-slate-50/80 focus:bg-white border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-400 transition"
              />
              {historySearch && (
                <button
                  type="button"
                  onClick={() => setHistorySearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <div className="flex gap-1.5 bg-slate-100 p-1 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => setHistoryFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  historyFilter === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {hText.all} ({scanHistory.length})
              </button>
              <button
                type="button"
                onClick={() => setHistoryFilter('safe')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  historyFilter === 'safe' ? 'bg-emerald-500 text-white shadow-sm' : 'text-slate-500 hover:text-emerald-600'
                }`}
              >
                {hText.safe} ({safeCount})
              </button>
              <button
                type="button"
                onClick={() => setHistoryFilter('risk')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  historyFilter === 'risk' ? 'bg-rose-500 text-white shadow-sm' : 'text-slate-500 hover:text-rose-600'
                }`}
              >
                {hText.risk} ({riskCount})
              </button>
            </div>
          </div>
        )}

        {/* 紀錄清單 */}
        {loadingHistory ? (
          <div className="py-8 text-center text-sm font-bold text-slate-400 animate-pulse">Loading...</div>
        ) : scanHistory.length === 0 ? (
          <div className="py-10 text-center bg-slate-50/70 rounded-2xl border border-dashed border-slate-200 px-4">
            <Clock size={30} className="text-slate-300 mx-auto mb-2" />
            <p className="text-sm text-slate-400 font-semibold">{hText.empty}</p>
          </div>
        ) : filteredHistory.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-400 font-semibold bg-slate-50/70 rounded-2xl">
            {hText.noMatch}
          </div>
        ) : (
          <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
            {filteredHistory.map((rec) => {
              const isSelected = activeHistoryId === rec.id;
              return (
                <div
                  key={rec.id}
                  onClick={() => handleSelectHistory(rec)}
                  className={`p-3.5 rounded-2xl border transition cursor-pointer flex items-center gap-3.5 ${
                    isSelected
                      ? 'bg-blue-50/60 border-blue-300 ring-1 ring-blue-200'
                      : 'bg-slate-50/80 hover:bg-slate-100/80 border-slate-100'
                  }`}
                >
                  {/* 縮圖或安全／警示狀態圖示 */}
                  {rec.thumbnail ? (
                    <img
                      src={rec.thumbnail}
                      alt={rec.title}
                      className="w-14 h-14 rounded-xl object-cover shrink-0 border border-slate-200"
                    />
                  ) : (
                    <div
                      className={`w-14 h-14 rounded-xl flex items-center justify-center shrink-0 border ${
                        rec.safe
                          ? 'bg-emerald-50 text-emerald-600 border-emerald-100'
                          : 'bg-rose-50 text-rose-600 border-rose-100'
                      }`}
                    >
                      {rec.source === 'barcode' ? <Barcode size={24} /> : rec.safe ? <CheckCircle size={24} /> : <AlertCircle size={24} />}
                    </div>
                  )}

                  {/* 品名、狀態標籤、檢出過敏原與時間 */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap mb-1">
                      <span
                        className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full border ${
                          rec.safe
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}
                      >
                        {rec.safe ? hText.badgeSafe : hText.badgeRisk}
                      </span>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white text-slate-500 border border-slate-200">
                        {getSourceLabel(rec.source)}
                      </span>
                    </div>

                    <div className="font-extrabold text-sm text-slate-800 truncate">{rec.title}</div>

                    {!rec.safe && rec.allergens && rec.allergens.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {rec.allergens.slice(0, 3).map((a, idx) => (
                          <span key={idx} className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-100/80 text-rose-700">
                            {a}
                          </span>
                        ))}
                        {rec.allergens.length > 3 && (
                          <span className="text-[10px] font-bold text-slate-400">+{rec.allergens.length - 3}</span>
                        )}
                      </div>
                    )}

                    <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
                      <Clock size={11} />
                      <span>
                        {new Date(rec.timestamp).toLocaleString(isZh ? 'zh-TW' : 'en-US', {
                          year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
                        })}
                      </span>
                    </div>
                  </div>

                  {/* 單筆刪除按鈕 */}
                  <button
                    type="button"
                    onClick={(e) => handleDeleteHistoryItem(rec.id, e)}
                    title={isZh ? '刪除此紀錄' : 'Delete record'}
                    className="p-2 rounded-xl bg-white border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition shrink-0 shadow-sm"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

const F8DetectiveAIView = ({ onBack }) => {
  const { t, profile, lang, addExp } = useAppContext();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [micLang, setMicLang] = useState(''); 

  useEffect(() => { setMessages([{ role: 'ai', text: t('ai_greeting') }]); }, [lang]); 

  const sendMessage = async (overrideMsg = null) => {
    const textToSend = overrideMsg || input.trim();
    if (!textToSend) return;
    const newMsgs = [...messages, { role: 'user', text: textToSend }];
    setMessages(newMsgs);
    if(!overrideMsg) setInput('');
    setIsLoading(true);

    const suspected = profile?.suspectedAllergy ? `(Suspected: ${profile.suspectedAllergy})` : '';
    const userAllergies = `Air: ${profile?.airAllergy?.join(',')}, ${profile?.customAirAllergy}; Food: ${profile?.foodAllergy?.join(',')}, ${profile?.customFoodAllergy}; Cosmetics: ${profile?.cosmeticAllergy?.join(',')}, ${profile?.customCosmeticAllergy}. ${suspected}`;
    const prompt = `You are "${t('ai_detective_name')}", an expert in allergy prevention and food safety. 
    The user profile: ${userAllergies}. User has Atopic Dermatitis: ${profile?.atopicDermatitis}.
    User asks: "${textToSend}". 
    Reply strictly in this language: ${lang}. Keep it friendly, clear, and informative. Use emojis.`;
    
    try {
      const reply = await callGemini(prompt);
      setMessages([...newMsgs, { role: 'ai', text: reply }]); addExp(5); 
    } catch (e) {
      setMessages([...newMsgs, { role: 'ai', text: e.message || 'Error connecting to AI...' }]);
    }
    setIsLoading(false);
  };

  return (
    <div className="p-4 max-w-2xl mx-auto">
      <div className="flex flex-col h-[calc(100vh-175px)] min-h-[460px] p-4 sm:p-5 bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-slate-100 relative">
        <div className="flex items-center border-b border-slate-100 pb-3 mb-3 gap-3">
          {onBack && <button onClick={onBack} className="text-slate-600 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-xl font-bold flex items-center text-sm transition"><ChevronLeft size={18} className="mr-1"/> {t('back')}</button>}
          <div className="flex-1 text-center pr-8">
            <h2 className="text-lg md:text-xl font-extrabold text-slate-900 flex items-center justify-center gap-2">🤖 {t('menu_f8')}</h2>
            <ArSub k="menu_f8" className="text-xs text-slate-400 font-medium mt-0.5 block" />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-4">
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`p-3.5 rounded-2xl max-w-[82%] shadow-sm text-sm sm:text-base ${m.role === 'user' ? 'bg-slate-900 text-white rounded-tr-sm' : 'bg-slate-100 text-slate-800 rounded-tl-sm leading-relaxed whitespace-pre-wrap'}`}>
                {m.text}
              </div>
            </div>
          ))}
          {isLoading && (
            <div className="flex justify-start">
              <div className="p-3.5 rounded-2xl bg-slate-100 text-slate-500 animate-pulse rounded-tl-sm">...</div>
            </div>
          )}
        </div>
        <div className="mt-3 pt-3 border-t border-slate-100 flex flex-col gap-2">
          <div className="flex gap-2 items-center text-xs text-slate-500 mb-1">
            <label className="font-bold">🗣️ {t('mic_lang_label')}</label>
            <select value={micLang} onChange={e => setMicLang(e.target.value)} className="border border-slate-200 bg-slate-50 rounded-lg px-2 py-1 outline-none focus:ring-1 focus:ring-indigo-500">
              <option value="">{t('mic_lang_default')}</option>
              <option value="cmn-Hant-TW">繁體中文</option>
              <option value="en-US">English</option>
              <option value="ja-JP">日本語</option>
              <option value="ko-KR">한국어</option>
              <option value="es-ES">Español</option>
              <option value="fr-FR">Français</option>
              <option value="vi-VN">Tiếng Việt</option>
              <option value="th-TH">ไทย</option>
            </select>
          </div>
          <div className="flex gap-2">
            <MicButton overrideLang={micLang || null} onResult={(text) => { setInput(prev => prev ? prev + ' ' + text : text); }} />
            <input value={input} onChange={e => setInput(e.target.value)} onKeyPress={e => e.key === 'Enter' && sendMessage()} placeholder={t('chat_placeholder')} className="flex-1 bg-slate-50/80 focus:bg-white border border-slate-200 p-3 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 transition" />
            <button onClick={() => sendMessage()} disabled={isLoading} className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-3 rounded-xl font-bold disabled:opacity-50 transition shadow-sm">{t('btn_send')}</button>
          </div>
        </div>
      </div>
    </div>
  );
};

const F3HubView = () => {
  const { t } = useAppContext();
  const [selectedGame, setSelectedGame] = useState(null);

  if (selectedGame === 'survival') return <F3GameView onBack={() => setSelectedGame(null)} />;
  if (selectedGame === 'quiz') return <F3QuizView onBack={() => setSelectedGame(null)} />;
  if (selectedGame === 'ai') return <F8DetectiveAIView onBack={() => setSelectedGame(null)} />;

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto flex flex-col items-center mt-6">
      <div className="w-16 h-16 rounded-3xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4 border border-indigo-100 shadow-sm">
        <Gamepad2 size={36} />
      </div>
      <div className="text-center mb-8">
        <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">{t('game_hub_title')}</h2>
        <ArSub k="game_hub_title" className="text-sm sm:text-base text-slate-400 font-semibold mt-1 block" />
      </div>
      
      <div className="flex flex-col gap-4 w-full max-w-md">
        <button onClick={() => setSelectedGame('ai')} className="bg-white hover:bg-slate-50/80 hover:-translate-y-0.5 active:scale-[0.98] transition-all rounded-3xl p-5 shadow-[0_4px_20px_rgba(15,23,42,0.04)] hover:shadow-[0_10px_28px_rgba(15,23,42,0.08)] flex items-center gap-4 border border-slate-100 text-left">
          <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 ring-1 ring-indigo-100">
            <MessageCircle size={28} />
          </div>
          <div>
            <div className="text-lg font-extrabold text-slate-800 leading-tight">{t('menu_f8')}</div>
            <ArSub k="menu_f8" className="text-xs font-medium text-slate-400 mt-0.5 mb-1 block text-left" />
            <div className="text-sm font-medium text-slate-500">{t('game_chat_desc')}</div>
          </div>
        </button>
        <button onClick={() => setSelectedGame('survival')} className="bg-white hover:bg-slate-50/80 hover:-translate-y-0.5 active:scale-[0.98] transition-all rounded-3xl p-5 shadow-[0_4px_20px_rgba(15,23,42,0.04)] hover:shadow-[0_10px_28px_rgba(15,23,42,0.08)] flex items-center gap-4 border border-slate-100 text-left">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 ring-1 ring-emerald-100">
            <Activity size={28} />
          </div>
          <div>
            <div className="text-lg font-extrabold text-slate-800 leading-tight">{t('game_survival_title')}</div>
            <ArSub k="game_survival_title" className="text-xs font-medium text-slate-400 mt-0.5 mb-1 block text-left" />
            <div className="text-sm font-medium text-slate-500">{t('game_survival_desc')}</div>
          </div>
        </button>
        <button onClick={() => setSelectedGame('quiz')} className="bg-white hover:bg-slate-50/80 hover:-translate-y-0.5 active:scale-[0.98] transition-all rounded-3xl p-5 shadow-[0_4px_20px_rgba(15,23,42,0.04)] hover:shadow-[0_10px_28px_rgba(15,23,42,0.08)] flex items-center gap-4 border border-slate-100 text-left">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 ring-1 ring-blue-100">
            <CheckCircle size={28} />
          </div>
          <div>
            <div className="text-lg font-extrabold text-slate-800 leading-tight">{t('game_quiz_title')}</div>
            <ArSub k="game_quiz_title" className="text-xs font-medium text-slate-400 mt-0.5 mb-1 block text-left" />
            <div className="text-sm font-medium text-slate-500">{t('game_quiz_desc')}</div>
          </div>
        </button>
      </div>
    </div>
  );
};

const F3GameView = ({ onBack }) => {
  const { profile, lang, t, showToast, addExp } = useAppContext();
  const [gameState, setGameState] = useState('idle'); 
  const [items, setItems] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [mistakes, setMistakes] = useState([]);
  const [timeLeft, setTimeLeft] = useState(100);
  const [feedback, setFeedback] = useState(null); 

  useEffect(() => {
    if (gameState !== 'playing' || feedback) return;
    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 2) { handleAnswer('timeout'); return 100; }
        return prev - 2; 
      });
    }, 100);
    return () => clearInterval(timer);
  }, [gameState, currentIndex, feedback]);

  const generateGameData = async () => {
    setGameState('loading'); setMistakes([]); setCurrentIndex(0); setScore(0); setCombo(0);
    const suspected = profile?.suspectedAllergy ? `(Suspected: ${profile.suspectedAllergy})` : '';
    const langMap = { 'zh-TW': 'Traditional Chinese', 'zh-CN': 'Simplified Chinese', 'en-US': 'English', 'es-ES': 'Spanish', 'ja-JP': 'Japanese', 'ko-KR': 'Korean', 'fr-FR': 'French', 'vi-VN': 'Vietnamese', 'th-TH': 'Thai' };
    const targetLang = langMap[lang] || lang;

    const prompt = `You are a game designer for an Allergy Survival Game. 
    The player's profile: ${JSON.stringify(profile)} ${suspected}. 
    Generate 10 items the player might encounter in daily life (food, cosmetics, environments).
    Some items MUST be DANGEROUS (triggering their specific allergies). Some items MUST be completely SAFE.
    CRITICAL: The output text for 'name' and 'reason' MUST BE STRICTLY in ${targetLang}.
    Output ONLY a JSON array of objects with this format:
    [ {"name": "Peanut Cake", "icon": "🍰", "isAllergen": true, "reason": "Contains peanuts, which you are allergic to."} ]`;
    
    try {
      let resText = await callGemini(prompt, "Return strictly valid JSON array only.");
      const data = JSON.parse(cleanJSON(resText)).slice(0, 10);
      setItems(data); setGameState('playing'); setTimeLeft(100);
    } catch (e) {
      showToast(e.message || t('toast_game_gen_failed'), 'error');
      setGameState('idle');
    }
  };

  const handleAnswer = (answer) => {
    if (feedback) return; 
    const currentItem = items[currentIndex];
    let isCorrect = false;
    let currentFeedback = '';
    
    if (answer === 'timeout') {
      currentFeedback = 'timeout'; setMistakes(prev => [...prev, { item: currentItem, userAction: t('timeout') }]); setCombo(0);
    } else {
      const userSaidSafe = answer === 'safe';
      isCorrect = (userSaidSafe === !currentItem.isAllergen);
      if (isCorrect) {
        currentFeedback = 'correct'; setScore(s => s + Math.floor(100 * (timeLeft / 100)) + (combo * 10)); setCombo(c => c + 1);
      } else {
        currentFeedback = 'wrong'; setCombo(0); setMistakes(prev => [...prev, { item: currentItem, userAction: userSaidSafe ? t('btn_safe') : t('btn_danger') }]);
      }
    }

    setFeedback(currentFeedback);
    setTimeout(() => {
      setFeedback(null);
      if (currentIndex < items.length - 1) { setCurrentIndex(i => i + 1); setTimeLeft(100); } 
      else { setGameState('result'); if (score > 500) addExp(20); }
    }, 600); 
  };

  if (gameState === 'idle') return (
    <div className="p-4 text-center max-w-md mx-auto mt-8">
      <div className="bg-white p-8 rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-slate-100">
        <div className="text-6xl mb-5">🕵️‍♂️</div>
        <div className="mb-4">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">{t('f3_title')}</h2>
          <ArSub k="f3_title" className="text-sm text-slate-400 font-semibold mt-1 block" />
        </div>
        <p className="mb-8 text-slate-500 text-base leading-relaxed">{t('f3_desc')}</p>
        <div className="flex flex-col gap-3">
          <button onClick={generateGameData} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white px-8 py-4 rounded-2xl font-bold shadow-md text-lg transition active:scale-95">{t('startQuiz')}</button>
          {onBack && <button onClick={onBack} className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 px-8 py-3 rounded-2xl font-bold transition">{t('back_to_hub')}</button>}
        </div>
      </div>
    </div>
  );

  if (gameState === 'loading') return (
    <div className="p-10 text-center flex flex-col items-center justify-center min-h-[50vh]">
       <div className="text-5xl animate-bounce mb-6">📦</div><div className="text-xl font-bold text-slate-600">{t('generatingQuiz')}</div>
    </div>
  );

  if (gameState === 'result') return (
    <div className="p-4 max-w-xl mx-auto text-center mt-4 pb-12">
      <div className="bg-white p-8 rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-slate-100 mb-6">
        <div className="mb-2">
          <h2 className="text-3xl font-extrabold text-slate-900">{t('game_over')}</h2>
          <ArSub k="game_over" className="text-sm text-slate-400 font-semibold mt-1 block" />
        </div>
        <p className="text-slate-500 mb-4">{t('quizScore')}</p>
        <div className="text-7xl text-emerald-500 font-black mb-8 drop-shadow-sm">{score}</div>
        <div className="flex gap-3 justify-center">
          <button onClick={generateGameData} className="bg-blue-600 hover:bg-blue-700 text-white px-7 py-3 rounded-full font-bold shadow-md transition">{t('play_again')}</button>
          {onBack && <button onClick={onBack} className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-7 py-3 rounded-full font-bold transition">{t('back_to_hub')}</button>}
        </div>
      </div>
      
      {mistakes.length > 0 ? (
        <div className="text-left bg-white p-6 rounded-3xl shadow-sm border border-slate-100">
          <div className="border-b border-slate-100 pb-2 mb-4">
            <h3 className="text-xl font-bold text-rose-600">🔍 {t('review_mistakes')}</h3>
            <ArSub k="review_mistakes" className="text-xs text-rose-400 font-normal mt-0.5 block text-left" />
          </div>
          <div className="space-y-4">
            {mistakes.map((m, idx) => (
              <div key={idx} className="bg-rose-50/70 p-4 rounded-2xl border border-rose-100">
                <div className="flex items-center gap-3 mb-2"><span className="text-3xl">{m.item.icon}</span><span className="font-bold text-lg text-slate-800">{m.item.name}</span></div>
                <div className="text-sm font-bold text-slate-500 mb-1">Your choice: <span className="text-rose-500">{m.userAction}</span> (Correct: {m.item.isAllergen ? t('btn_danger') : t('btn_safe')})</div>
                <div className="text-sm text-slate-700 bg-white p-2.5 rounded-xl border border-rose-100/80">💡 AI: {m.item.reason}</div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="text-lg text-emerald-600 font-bold bg-emerald-50 border border-emerald-100 p-6 rounded-3xl">{t('perfect_clear')}</div>
      )}
    </div>
  );

  const currentItem = items[currentIndex];
  let bgColorClass = "bg-[#F4F7FA]";
  if (feedback === 'correct') bgColorClass = "bg-emerald-100 transition-colors duration-200";
  if (feedback === 'wrong') bgColorClass = "bg-rose-100 transition-colors duration-200";
  if (feedback === 'timeout') bgColorClass = "bg-amber-100 transition-colors duration-200";

  return (
    <div className={`p-4 max-w-lg mx-auto min-h-[75vh] flex flex-col rounded-3xl ${bgColorClass} relative`}>
      <div className={`pt-2 pb-2 ${bgColorClass} transition-colors duration-200`}>
        <div className="flex justify-between items-center bg-white p-3.5 rounded-2xl shadow-sm mb-4 border border-slate-100">
          <div className="text-center"><div className="text-xs text-slate-400 font-bold">{t('score')}</div><div className="text-xl font-black text-blue-600">{score}</div></div>
          <div className="text-center font-bold text-slate-400 text-sm">Round {currentIndex + 1}/{items.length}</div>
          <div className="text-center"><div className="text-xs text-slate-400 font-bold">{t('combo')}</div><div className={`text-xl font-black ${combo > 2 ? 'text-amber-500 animate-pulse' : 'text-slate-800'}`}>x{combo}</div></div>
        </div>
        <div className="w-full bg-slate-200 h-2.5 rounded-full mb-2 overflow-hidden">
          <div className={`h-full rounded-full transition-all duration-100 ${timeLeft > 50 ? 'bg-emerald-500' : timeLeft > 20 ? 'bg-amber-400' : 'bg-rose-500'}`} style={{ width: `${timeLeft}%` }}></div>
        </div>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center relative my-4">
         <div className={`bg-white w-full max-h-[45vh] aspect-square rounded-[2.5rem] shadow-[0_16px_40px_rgba(15,23,42,0.08)] border-4 ${feedback === 'correct' ? 'border-emerald-400 scale-105' : feedback === 'wrong' ? 'border-rose-400 rotate-3' : feedback === 'timeout' ? 'border-amber-400 scale-95' : 'border-white'} transition-all duration-200 flex flex-col items-center justify-center p-6 text-center z-10`}>
            {feedback === 'timeout' ? <span className="text-8xl mb-4 animate-pulse">⏳</span> : <span className="text-8xl sm:text-9xl mb-4 drop-shadow-sm transform hover:scale-110 transition">{currentItem.icon}</span>}
            <h3 className="text-2xl sm:text-3xl font-black text-slate-800 leading-tight">{currentItem.name}</h3>
         </div>
         {feedback && (
           <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 z-20 pointer-events-none">
              {feedback === 'correct' && <span className="text-8xl drop-shadow-2xl opacity-90">⭕</span>}
              {feedback === 'wrong' && <span className="text-8xl drop-shadow-2xl opacity-90">❌</span>}
           </div>
         )}
      </div>

      <div className="pt-2 pb-4">
        <div className="flex gap-4">
          <button onClick={() => handleAnswer('danger')} disabled={feedback !== null} className="flex-1 bg-rose-500 hover:bg-rose-600 active:bg-rose-700 text-white py-5 rounded-3xl font-black text-xl shadow-[0_6px_0_rgb(190,18,60)] active:shadow-none active:translate-y-1.5 transition-all disabled:opacity-50 flex flex-col items-center gap-1">
            <span className="text-3xl">🚨</span><span className="text-base">{t('btn_danger')}</span>
          </button>
          <button onClick={() => handleAnswer('safe')} disabled={feedback !== null} className="flex-1 bg-emerald-500 hover:bg-emerald-600 active:bg-emerald-700 text-white py-5 rounded-3xl font-black text-xl shadow-[0_6px_0_rgb(4,120,87)] active:shadow-none active:translate-y-1.5 transition-all disabled:opacity-50 flex flex-col items-center gap-1">
            <span className="text-3xl">⭕</span><span className="text-base">{t('btn_safe')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

const F3QuizView = ({ onBack }) => {
  const { profile, lang, t, showToast, addExp } = useAppContext();
  const [quiz, setQuiz] = useState(null);
  const [loadingQuiz, setLoadingQuiz] = useState(false);
  const [currentQ, setCurrentQ] = useState(0);
  const [score, setScore] = useState(0);
  const [showResult, setShowResult] = useState(false);
  const [selectedOpt, setSelectedOpt] = useState(null);

  const generateQuiz = async () => {
    setLoadingQuiz(true); setQuiz(null); setShowResult(false); setCurrentQ(0); setScore(0);
    const suspected = profile?.suspectedAllergy ? `(Suspected: ${profile.suspectedAllergy})` : '';
    const langMap = { 'zh-TW': 'Traditional Chinese', 'zh-CN': 'Simplified Chinese', 'en-US': 'English', 'es-ES': 'Spanish', 'ja-JP': 'Japanese', 'ko-KR': 'Korean', 'fr-FR': 'French', 'vi-VN': 'Vietnamese', 'th-TH': 'Thai' };
    const targetLang = langMap[lang] || lang;

    const prompt = `You are a professional allergist and health educator.
    The user's allergy profile: ${JSON.stringify(profile)} ${suspected}.
    Task: Generate a 10-question educational multiple-choice quiz to test their knowledge on HOW TO PROTECT THEMSELVES from their specific allergens.
    Topics should include: hidden sources of these allergens in daily food/cosmetics, cross-reactivity, reading ingredient labels, and emergency first aid.
    CRITICAL RULE: DO NOT ask the user "what are your allergies?". Ask practical, situational, or scientific questions.
    CRITICAL: All generated text MUST BE STRICTLY in ${targetLang}. 
    Output ONLY a valid JSON array of objects: [{"q":"question string","options":["o1","o2","o3","o4"],"answer":0,"exp":"explanation"}].`;

    try {
      let resText = await callGemini(prompt, "Return JSON");
      setQuiz(JSON.parse(cleanJSON(resText)).slice(0, 10));
    } catch (e) { showToast(e.message || t('toast_quiz_gen_failed'), 'error'); }
    setLoadingQuiz(false);
  };

  if (!quiz && !loadingQuiz) return (
    <div className="p-4 text-center max-w-md mx-auto mt-8">
      <div className="bg-white p-8 rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-slate-100">
        <div className="text-6xl mb-5">🧠</div>
        <div className="mb-4">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">{t('game_quiz_title')}</h2>
          <ArSub k="game_quiz_title" className="text-sm text-slate-400 font-semibold mt-1 block" />
        </div>
        <p className="mb-8 text-slate-500 text-base leading-relaxed">{t('game_quiz_desc')}</p>
        <div className="flex flex-col gap-3">
          <button onClick={generateQuiz} className="w-full bg-blue-600 hover:bg-blue-700 text-white px-8 py-4 rounded-2xl font-bold shadow-md text-lg transition active:scale-95">{t('startQuizQA')}</button>
          {onBack && <button onClick={onBack} className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 px-8 py-3 rounded-2xl font-bold transition">{t('back_to_hub')}</button>}
        </div>
      </div>
    </div>
  );
  if (loadingQuiz) return <div className="p-10 text-center flex flex-col items-center justify-center min-h-[50vh]"><div className="text-5xl animate-bounce mb-6">🧠</div><div className="text-xl font-bold text-slate-600">{t('generatingQuiz')}</div></div>;
  if (showResult) return (
    <div className="p-4 max-w-xl mx-auto text-center mt-6 pb-12">
      <div className="bg-white p-8 rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-slate-100">
        <div className="mb-2">
          <h2 className="text-3xl font-extrabold text-slate-900">{t('game_over')}</h2>
          <ArSub k="game_over" className="text-sm text-slate-400 font-semibold mt-1 block" />
        </div>
        <p className="text-slate-500 mb-4">{t('quizScore')}</p>
        <div className="text-7xl text-blue-600 font-black mb-8">{score} / 100</div>
        <div className="flex gap-3 justify-center">
          <button onClick={generateQuiz} className="bg-blue-600 hover:bg-blue-700 text-white px-7 py-3 rounded-full font-bold shadow-md transition">{t('play_again')}</button>
          {onBack && <button onClick={onBack} className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-7 py-3 rounded-full font-bold transition">{t('back_to_hub')}</button>}
        </div>
      </div>
    </div>
  );

  const qData = quiz[currentQ];
  return (
    <div className="p-4 max-w-lg mx-auto mt-4">
      <div className="bg-white p-6 rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-slate-100">
        <div className="flex justify-between text-sm font-bold text-slate-400 mb-4"><span>Q {currentQ + 1} / {quiz.length}</span><span className="text-blue-600">Score: {score}</span></div>
        <h3 className="text-lg font-extrabold text-slate-900 mb-6 leading-relaxed">{qData.q}</h3>
        <div className="space-y-3">
          {qData.options.map((opt, idx) => {
            let bgClass = "bg-slate-50/70 hover:bg-slate-100 border-slate-200 text-slate-800";
            if (selectedOpt !== null) {
              if (idx === qData.answer) bgClass = "bg-emerald-100 border-emerald-400 text-emerald-900";
              else if (idx === selectedOpt) bgClass = "bg-rose-100 border-rose-400 text-rose-900";
            }
            return <button key={idx} disabled={selectedOpt !== null} onClick={() => { 
              setSelectedOpt(idx); 
              setTimeout(() => { 
                if (idx === qData.answer) setScore(s => s + 10); 
                if (currentQ < quiz.length - 1) { setCurrentQ(currentQ + 1); setSelectedOpt(null); } 
                else { setShowResult(true); if (score + (idx === qData.answer ? 10 : 0) >= 60) addExp(15); } 
              }, 1500); 
            }} className={`w-full text-left p-4 rounded-2xl border font-medium transition ${bgClass}`}>{opt}</button>
          })}
        </div>
        {selectedOpt !== null && <div className="mt-6 p-4 bg-blue-50/80 border border-blue-100 rounded-2xl text-base text-blue-900"><strong>{t('quiz_exp')}</strong> {qData.exp}</div>}
      </div>
    </div>
  );
};

const F4LogsView = () => {
  const { baseUser, appUser, db, appId, profile, lang, t, handleSendToLine, showToast, addExp } = useAppContext();
  const [logs, setLogs] = useState([]);
  const [item, setItem] = useState('');
  const [symptoms, setSymptoms] = useState('');
  const [analysis, setAnalysis] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  // 編輯、刪除與醫師報告預覽狀態
  const [editingId, setEditingId] = useState(null);
  const [editItem, setEditItem] = useState('');
  const [editSymptoms, setEditSymptoms] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);

  const isZh = lang.startsWith('zh');
  const isEn = lang === 'en-US';
  const uiText = {
    edit: isZh ? '編輯' : 'Edit',
    del: isZh ? '刪除' : 'Delete',
    save: isZh ? '儲存' : 'Save',
    updated: isZh ? '紀錄已更新！' : 'Record updated!',
    deleted: isZh ? '紀錄已刪除！' : 'Record deleted!',
    actionFailed: isZh ? '操作失敗，請重試' : 'Action failed. Please retry.',
    confirmDelTitle: isZh ? '確認刪除此筆紀錄？' : 'Delete this record?',
    confirmDelDesc: isZh ? '刪除後將無法復原，並同步更新統計圖表。' : 'This action cannot be undone and will update your chart.',
    confirmDelBtn: isZh ? '確認刪除' : 'Delete',
    emptyHint: isZh ? '尚無紀錄，請先從上方新增第一筆追蹤資料。' : 'No records yet. Add your first entry above.',
    exportBtn: isZh ? '醫師就診報告 (PDF / 列印)' : 'Clinical Summary (PDF / Print)',
    reportTitle: isZh ? '過敏原追蹤與醫師就診摘要報告' : 'Clinical Allergy & Symptom Summary Report',
    printNow: isZh ? '列印 / 另存 PDF' : 'Print / Save as PDF',
    printHint: isZh ? '提示：在列印視窗的「目的地」選擇「另存為 PDF」即可下載檔案。' : 'Tip: Choose "Save as PDF" as the destination in the print dialog to download.',
    secProfile: isZh ? '一、病患基本資料與過敏檔案' : '1. Patient & Allergy Profile',
    secTriggers: isZh ? '二、高頻觸發項目統計' : '2. Top Trigger Frequency',
    secAI: isZh ? '三、AI 臨床趨勢分析摘要' : '3. AI Clinical Trend Summary',
    secLogs: isZh ? '四、近期接觸與症狀紀錄明細' : '4. Chronological Symptom & Exposure Log',
    noAIHint: isZh ? '尚未產出 AI 趨勢分析（可先點擊「產出 AI 分析報告」後再重新匯出完整版）。' : 'AI trend report not generated yet. Run "Generate AI Report" first to include clinical insights.',
    disclaimer: isZh
      ? '免責聲明：本摘要報告由 異起舒膚｜DermaCare 系統依據使用者自行登錄之過敏與肌膚照護檔案及日常紀錄彙整生成，僅供門診醫師問診參考，不構成正式醫療診斷或處方。'
      : 'Disclaimer: This summary is generated by DermaCare (異起舒膚) from user-logged data for clinical consultation reference only and does not replace professional medical diagnosis.'
  };

  useEffect(() => {
    if (!baseUser || !appUser) return;
    getDocs(query(collection(db, 'artifacts', appId, 'public', 'data', 'logs'))).then(snap => {
      setLogs(snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(d => d.username === appUser).sort((a, b) => b.timestamp - a.timestamp));
    });
  }, [baseUser, appUser, db, appId]);

  const addLog = async (e) => {
    e.preventDefault();
    if (!item.trim() || !symptoms.trim()) return;
    try {
      const newLog = { username: appUser, item: item.trim(), symptoms: symptoms.trim(), timestamp: new Date().getTime() };
      const docRef = await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'logs'), newLog);
      setLogs(prev => [{ id: docRef.id, ...newLog }, ...prev].sort((a, b) => b.timestamp - a.timestamp));
      setItem('');
      setSymptoms('');
      addExp(5);
      showToast(t('toast_log_added'));
    } catch (err) {
      showToast(uiText.actionFailed, 'error');
    }
  };

  const startEdit = (log) => {
    setEditingId(log.id);
    setEditItem(log.item);
    setEditSymptoms(log.symptoms);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditItem('');
    setEditSymptoms('');
  };

  const saveEdit = async (id) => {
    const cleanItem = editItem.trim();
    const cleanSymptoms = editSymptoms.trim();
    if (!cleanItem || !cleanSymptoms) {
      showToast(t('errRequired'), 'error');
      return;
    }
    setIsUpdating(true);
    try {
      const docRef = doc(db, 'artifacts', appId, 'public', 'data', 'logs', id);
      await updateDoc(docRef, { item: cleanItem, symptoms: cleanSymptoms });
      setLogs(prev => prev.map(l => (l.id === id ? { ...l, item: cleanItem, symptoms: cleanSymptoms } : l)));
      cancelEdit();
      showToast(uiText.updated);
    } catch (err) {
      showToast(uiText.actionFailed, 'error');
    }
    setIsUpdating(false);
  };

  const confirmDelete = async () => {
    if (!deleteTarget?.id) return;
    setIsDeleting(true);
    try {
      await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'logs', deleteTarget.id));
      setLogs(prev => prev.filter(l => l.id !== deleteTarget.id));
      if (editingId === deleteTarget.id) cancelEdit();
      setDeleteTarget(null);
      showToast(uiText.deleted);
    } catch (err) {
      showToast(uiText.actionFailed, 'error');
    }
    setIsDeleting(false);
  };

  const chartData = Object.values(logs.reduce((acc, log) => {
    acc[log.item] = acc[log.item] || { name: log.item, count: 0 };
    acc[log.item].count += 1;
    return acc;
  }, {})).sort((a, b) => b.count - a.count).slice(0, 5);

  const runAnalysis = async () => {
    if (logs.length === 0) return;
    setIsAnalyzing(true);
    const suspected = profile?.suspectedAllergy ? `(Suspect: ${profile.suspectedAllergy})` : '';
    const prompt = `Profile: ${JSON.stringify(profile)} ${suspected}. (Atopic: ${profile?.atopicDermatitis}). Logs: ${logs.map(l => `${l.item}(${l.symptoms})`).join(', ')}. Analyze patterns. Format: 1.📈【Trend】 2.⚠️【Suspects】 3.🛡️【Advice】. Language:${lang}`;
    try { setAnalysis(await callGemini(prompt)); } catch (e) { showToast(e.message, 'error'); }
    setIsAnalyzing(false);
  };

  // 📋 彙整病患過敏原資料（相容所有欄位命名）
  const formatCategoryAllergens = (arr, customA, customB) => {
    const base = (arr || []).filter(x => x && x !== 'none').map(k => (t(k) !== k ? t(k) : k));
    const extras = [customA, customB].filter(x => x && x.trim()).map(x => x.trim());
    const merged = Array.from(new Set([...base, ...extras]));
    return merged.length > 0 ? merged.join('、') : t('none');
  };

  const airText = formatCategoryAllergens(profile?.airAllergy, profile?.customAirAllergy, profile?.customAir);
  const foodText = formatCategoryAllergens(profile?.foodAllergy, profile?.customFoodAllergy, profile?.customFood);
  const cosmeticText = formatCategoryAllergens(profile?.cosmeticAllergy, profile?.customCosmeticAllergy, profile?.customCosmetic);
  const generatedTime = new Date().toLocaleString(isZh ? 'zh-TW' : 'en-US', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
  });
  const reportSerial = `DC-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${(profile?.username || 'USER').slice(0, 4).toUpperCase()}`;

  const escapeHtml = (str) => String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  // 🖨️ 產出獨立 A4 醫療級排版並呼叫系統列印／另存 PDF（含 iframe 防阻擋備援）
  const handlePrintClinicalReport = () => {
    const totalLogs = logs.length || 1;
    const triggerRowsHtml = chartData.length > 0
      ? chartData.map((d) => {
          const pct = Math.round((d.count / totalLogs) * 100);
          return `
            <div class="bar-row">
              <div class="bar-label">${escapeHtml(d.name)}</div>
              <div class="bar-track"><div class="bar-fill" style="width:${Math.max(pct, 6)}%"></div></div>
              <div class="bar-val">${d.count} ${isZh ? '次' : 'x'} (${pct}%)</div>
            </div>
          `;
        }).join('')
      : `<p class="muted">${escapeHtml(t('f4_no_data'))}</p>`;

    const logRowsHtml = logs.length > 0
      ? logs.map((l, idx) => {
          const dt = new Date(l.timestamp).toLocaleString(isZh ? 'zh-TW' : 'en-US', {
            year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
          });
          return `
            <tr>
              <td style="width:36px;text-align:center;color:#64748b;">${idx + 1}</td>
              <td style="width:140px;white-space:nowrap;color:#475569;">${escapeHtml(dt)}</td>
              <td style="font-weight:700;color:#0f172a;">${escapeHtml(l.item)}</td>
              <td style="color:#be123c;">${escapeHtml(l.symptoms)}</td>
            </tr>
          `;
        }).join('')
      : `<tr><td colspan="4" style="text-align:center;color:#94a3b8;padding:16px;">${escapeHtml(t('f4_no_data'))}</td></tr>`;

    const htmlContent = `<!DOCTYPE html>
<html lang="${isZh ? 'zh-Hant' : 'en'}">
<head>
  <meta charset="UTF-8" />
  <title>異起舒膚｜DermaCare - ${escapeHtml(uiText.reportTitle)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft JhengHei", "Noto Sans TC", sans-serif; color: #0f172a; background: #ffffff; margin: 0; padding: 12px; font-size: 13px; line-height: 1.55; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2.5px solid #0f766e; padding-bottom: 12px; margin-bottom: 18px; }
    .brand { font-size: 12px; font-weight: 800; color: #0f766e; letter-spacing: 0.06em; text-transform: uppercase; }
    .title { font-size: 20px; font-weight: 800; color: #0f172a; margin: 4px 0 2px; }
    .sub-ar { font-size: 12px; color: #64748b; direction: rtl; text-align: left; }
    .meta { text-align: right; font-size: 11px; color: #475569; line-height: 1.7; }
    .section { margin-bottom: 18px; page-break-inside: avoid; }
    .sec-title { font-size: 14px; font-weight: 800; color: #0f172a; background: #f1f5f9; border-left: 4px solid #0f766e; padding: 6px 10px; border-radius: 4px; margin-bottom: 10px; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px 16px; padding: 10px 12px; border: 1px solid #e2e8f0; border-radius: 8px; }
    .kv { font-size: 12.5px; }
    .kv strong { color: #334155; }
    .allergen-box { margin-top: 8px; padding: 10px 12px; border: 1px solid #fecdd3; background: #fff1f2; border-radius: 8px; }
    .allergen-row { margin-bottom: 4px; font-size: 12.5px; }
    .allergen-row:last-child { margin-bottom: 0; }
    .suspect { margin-top: 6px; padding-top: 6px; border-top: 1px dashed #fda4af; color: #b45309; font-weight: 700; }
    .bar-row { display: flex; align-items: center; gap: 10px; margin-bottom: 7px; }
    .bar-label { width: 130px; font-weight: 700; font-size: 12.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .bar-track { flex: 1; height: 12px; background: #f1f5f9; border-radius: 999px; overflow: hidden; }
    .bar-fill { height: 100%; background: #7c3aed; border-radius: 999px; }
    .bar-val { width: 90px; text-align: right; font-size: 12px; color: #475569; font-weight: 700; }
    .ai-box { padding: 12px 14px; border: 1px solid #c7d2fe; background: #eef2ff; border-radius: 8px; white-space: pre-wrap; font-size: 12.5px; color: #1e1b4b; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th { background: #f8fafc; color: #334155; font-weight: 800; text-align: left; padding: 8px; border-bottom: 2px solid #cbd5e1; }
    td { padding: 7px 8px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
    .muted { color: #64748b; font-style: italic; font-size: 12px; margin: 4px 0; }
    .footer { margin-top: 20px; padding-top: 10px; border-top: 1px solid #cbd5e1; font-size: 11px; color: #64748b; line-height: 1.6; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">異起舒膚｜DermaCare Smart Skin &amp; Allergen Care System</div>
      <div class="title">${escapeHtml(uiText.reportTitle)}</div>
    </div>
    <div class="meta">
      <div><strong>ID:</strong> ${escapeHtml(reportSerial)}</div>
      <div><strong>${isZh ? '產出時間' : 'Generated'}:</strong> ${escapeHtml(generatedTime)}</div>
      <div><strong>${isZh ? '紀錄總數' : 'Total Logs'}:</strong> ${logs.length}</div>
    </div>
  </div>

  <div class="section">
    <div class="sec-title">${escapeHtml(uiText.secProfile)}</div>
    <div class="grid">
      <div class="kv"><strong>${isZh ? '使用者帳號' : 'Patient ID'}：</strong>${escapeHtml(profile?.username || '-')}</div>
      <div class="kv"><strong>${escapeHtml(t('dob'))}：</strong>${escapeHtml(profile?.dob || '-')}</div>
      <div class="kv"><strong>${escapeHtml(t('location'))}：</strong>${escapeHtml(profile?.location || '-')}</div>
      <div class="kv"><strong>${escapeHtml(t('chronic'))}：</strong>${escapeHtml(profile?.chronic || t('none'))}</div>
      <div class="kv"><strong>${escapeHtml(t('atopicDermatitis'))}：</strong>${profile?.atopicDermatitis ? (isZh ? '有 (Yes)' : 'Yes') : (isZh ? '無 (No)' : 'No')}</div>
      <div class="kv"><strong>${escapeHtml(t('race'))}：</strong>${escapeHtml(profile?.race || '-')}</div>
    </div>
    <div class="allergen-box">
      <div class="allergen-row"><strong>${escapeHtml(t('airAllergy'))}：</strong>${escapeHtml(airText)}</div>
      <div class="allergen-row"><strong>${escapeHtml(t('foodAllergy'))}：</strong>${escapeHtml(foodText)}</div>
      <div class="allergen-row"><strong>${escapeHtml(t('cosmeticAllergy'))}：</strong>${escapeHtml(cosmeticText)}</div>
      ${profile?.suspectedAllergy ? `<div class="allergen-row suspect">${escapeHtml(t('suspectedLabel'))}：${escapeHtml(profile.suspectedAllergy)}</div>` : ''}
    </div>
  </div>

  <div class="section">
    <div class="sec-title">${escapeHtml(uiText.secTriggers)}</div>
    ${triggerRowsHtml}
  </div>

  <div class="section">
    <div class="sec-title">${escapeHtml(uiText.secAI)}</div>
    ${analysis ? `<div class="ai-box">${escapeHtml(analysis)}</div>` : `<p class="muted">${escapeHtml(uiText.noAIHint)}</p>`}
  </div>

  <div class="section" style="page-break-inside:auto;">
    <div class="sec-title">${escapeHtml(uiText.secLogs)}</div>
    <table>
      <thead>
        <tr>
          <th style="text-align:center;">#</th>
          <th>${isZh ? '紀錄時間' : 'Date & Time'}</th>
          <th>${escapeHtml(t('logItem'))}</th>
          <th>${escapeHtml(t('logSymptoms'))}</th>
        </tr>
      </thead>
      <tbody>${logRowsHtml}</tbody>
    </table>
  </div>

  <div class="footer">${escapeHtml(uiText.disclaimer)}</div>
</body>
</html>`;

    // 優先使用新視窗列印；若瀏覽器攔截彈窗則自動切換隱藏 iframe 列印
    const printWin = window.open('', '_blank', 'width=920,height=1000');
    if (printWin) {
      printWin.document.open();
      printWin.document.write(htmlContent);
      printWin.document.close();
      setTimeout(() => {
        printWin.focus();
        printWin.print();
      }, 250);
    } else {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);
      const docIframe = iframe.contentWindow.document;
      docIframe.open();
      docIframe.write(htmlContent);
      docIframe.close();
      setTimeout(() => {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
        setTimeout(() => document.body.removeChild(iframe), 1500);
      }, 250);
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto flex flex-col gap-6">
      {/* 🩺 頂部快速匯出醫師報告操作列 */}
      <div className="bg-white px-5 py-4 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <Activity size={22} className="text-violet-600" /> {t('f4_title')}
          </h2>
          <ArSub k="f4_title" className="text-xs text-slate-400 font-normal mt-0.5 block text-left" />
        </div>
        <button
          type="button"
          onClick={() => setShowReportModal(true)}
          className="bg-teal-600 hover:bg-teal-700 active:scale-95 text-white font-bold px-5 py-2.5 rounded-2xl shadow-sm transition flex items-center justify-center gap-2 text-sm sm:text-base shrink-0"
        >
          <FileText size={18} />
          <span>{uiText.exportBtn}</span>
        </button>
      </div>

      {/* 📄 醫師就診摘要報告預覽彈窗（強制紙本白底高對比預覽） */}
      {showReportModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white rounded-3xl w-full max-w-3xl max-h-[88vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-[fadeIn_0.25s_ease-out]">
            {/* 彈窗頂部工具列 */}
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-teal-50 text-teal-600 border border-teal-100 flex items-center justify-center shrink-0">
                  <FileText size={20} />
                </div>
                <div className="min-w-0">
                  <h3 className="font-extrabold text-base sm:text-lg text-slate-900 truncate">{uiText.reportTitle}</h3>
                  <p className="text-xs text-slate-400 truncate">{uiText.printHint}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="p-2 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition shrink-0"
              >
                <X size={20} />
              </button>
            </div>

            {/* A4 紙本預覽區（刻意不使用 bg-white 類別，讓深色模式下也保持清晰白紙預覽） */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6" style={{ backgroundColor: '#e2e8f0' }}>
              <div
                className="mx-auto rounded-2xl shadow-lg p-6 sm:p-8 space-y-5"
                style={{ backgroundColor: '#ffffff', color: '#0f172a', maxWidth: '720px' }}
              >
                {/* 頁首 */}
                <div style={{ borderBottom: '2px solid #0f766e', paddingBottom: '12px' }} className="flex flex-wrap justify-between gap-3">
                  <div>
                    <div style={{ color: '#0f766e', fontSize: '11px', fontWeight: 800, letterSpacing: '0.06em' }}>
                      異起舒膚｜DERMACARE SMART SKIN & ALLERGEN CARE
                    </div>
                    <div style={{ color: '#0f172a', fontSize: '19px', fontWeight: 800, marginTop: '4px' }}>
                      {uiText.reportTitle}
                    </div>
                  </div>
                  <div style={{ color: '#475569', fontSize: '11px', lineHeight: 1.7 }} className="sm:text-right">
                    <div><strong>ID:</strong> {reportSerial}</div>
                    <div><strong>{isZh ? '產出時間' : 'Generated'}:</strong> {generatedTime}</div>
                    <div><strong>{isZh ? '紀錄總數' : 'Total Logs'}:</strong> {logs.length}</div>
                  </div>
                </div>

                {/* 區塊一：病患與過敏原檔案 */}
                <div>
                  <div style={{ backgroundColor: '#f1f5f9', borderLeft: '4px solid #0f766e', color: '#0f172a', padding: '6px 10px', borderRadius: '4px', fontWeight: 800, fontSize: '13px', marginBottom: '8px' }}>
                    {uiText.secProfile}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 rounded-xl" style={{ border: '1px solid #e2e8f0', fontSize: '12.5px', color: '#1e293b' }}>
                    <div><strong>{isZh ? '使用者帳號' : 'Patient ID'}：</strong>{profile?.username || '-'}</div>
                    <div><strong>{t('dob')}：</strong>{profile?.dob || '-'}</div>
                    <div><strong>{t('location')}：</strong>{profile?.location || '-'}</div>
                    <div><strong>{t('chronic')}：</strong>{profile?.chronic || t('none')}</div>
                    <div><strong>{t('atopicDermatitis')}：</strong>{profile?.atopicDermatitis ? (isZh ? '有 (Yes)' : 'Yes') : (isZh ? '無 (No)' : 'No')}</div>
                    <div><strong>{t('race')}：</strong>{profile?.race || '-'}</div>
                  </div>
                  <div className="mt-2.5 p-3 rounded-xl space-y-1" style={{ backgroundColor: '#fff1f2', border: '1px solid #fecdd3', fontSize: '12.5px', color: '#1e293b' }}>
                    <div><strong>{t('airAllergy')}：</strong>{airText}</div>
                    <div><strong>{t('foodAllergy')}：</strong>{foodText}</div>
                    <div><strong>{t('cosmeticAllergy')}：</strong>{cosmeticText}</div>
                    {profile?.suspectedAllergy && (
                      <div style={{ borderTop: '1px dashed #fda4af', paddingTop: '6px', marginTop: '6px', color: '#b45309', fontWeight: 700 }}>
                        {t('suspectedLabel')}：{profile.suspectedAllergy}
                      </div>
                    )}
                  </div>
                </div>

                {/* 區塊二：高頻觸發項目 */}
                <div>
                  <div style={{ backgroundColor: '#f1f5f9', borderLeft: '4px solid #0f766e', color: '#0f172a', padding: '6px 10px', borderRadius: '4px', fontWeight: 800, fontSize: '13px', marginBottom: '10px' }}>
                    {uiText.secTriggers}
                  </div>
                  {chartData.length > 0 ? (
                    <div className="space-y-2">
                      {chartData.map((d, idx) => {
                        const pct = Math.round((d.count / (logs.length || 1)) * 100);
                        return (
                          <div key={idx} className="flex items-center gap-3" style={{ fontSize: '12.5px' }}>
                            <div className="w-28 sm:w-36 font-bold truncate" style={{ color: '#0f172a' }}>{d.name}</div>
                            <div className="flex-1 h-3 rounded-full overflow-hidden" style={{ backgroundColor: '#f1f5f9' }}>
                              <div className="h-full rounded-full" style={{ width: `${Math.max(pct, 6)}%`, backgroundColor: '#7c3aed' }}></div>
                            </div>
                            <div className="w-20 text-right font-bold" style={{ color: '#475569' }}>{d.count} {isZh ? '次' : 'x'} ({pct}%)</div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p style={{ color: '#64748b', fontSize: '12px', fontStyle: 'italic' }}>{t('f4_no_data')}</p>
                  )}
                </div>

                {/* 區塊三：AI 臨床趨勢分析 */}
                <div>
                  <div style={{ backgroundColor: '#f1f5f9', borderLeft: '4px solid #0f766e', color: '#0f172a', padding: '6px 10px', borderRadius: '4px', fontWeight: 800, fontSize: '13px', marginBottom: '8px' }}>
                    {uiText.secAI}
                  </div>
                  {analysis ? (
                    <div className="p-3.5 rounded-xl whitespace-pre-wrap" style={{ backgroundColor: '#eef2ff', border: '1px solid #c7d2fe', color: '#1e1b4b', fontSize: '12.5px', lineHeight: 1.6 }}>
                      {analysis}
                    </div>
                  ) : (
                    <p style={{ color: '#64748b', fontSize: '12px', fontStyle: 'italic' }}>{uiText.noAIHint}</p>
                  )}
                </div>

                {/* 區塊四：近期紀錄明細表 */}
                <div>
                  <div style={{ backgroundColor: '#f1f5f9', borderLeft: '4px solid #0f766e', color: '#0f172a', padding: '6px 10px', borderRadius: '4px', fontWeight: 800, fontSize: '13px', marginBottom: '8px' }}>
                    {uiText.secLogs}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left" style={{ borderCollapse: 'collapse', fontSize: '12px' }}>
                      <thead>
                        <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #cbd5e1', color: '#334155' }}>
                          <th className="py-2 px-2 text-center">#</th>
                          <th className="py-2 px-2">{isZh ? '紀錄時間' : 'Date & Time'}</th>
                          <th className="py-2 px-2">{t('logItem')}</th>
                          <th className="py-2 px-2">{t('logSymptoms')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {logs.length > 0 ? logs.map((l, idx) => (
                          <tr key={l.id || idx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                            <td className="py-2 px-2 text-center" style={{ color: '#64748b' }}>{idx + 1}</td>
                            <td className="py-2 px-2 whitespace-nowrap" style={{ color: '#475569' }}>
                              {new Date(l.timestamp).toLocaleString(isZh ? 'zh-TW' : 'en-US', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
                            </td>
                            <td className="py-2 px-2 font-bold" style={{ color: '#0f172a' }}>{l.item}</td>
                            <td className="py-2 px-2" style={{ color: '#be123c' }}>{l.symptoms}</td>
                          </tr>
                        )) : (
                          <tr>
                            <td colSpan={4} className="py-4 text-center" style={{ color: '#94a3b8' }}>{t('f4_no_data')}</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div style={{ borderTop: '1px solid #cbd5e1', paddingTop: '10px', color: '#64748b', fontSize: '11px', lineHeight: 1.5 }}>
                  {uiText.disclaimer}
                </div>
              </div>
            </div>

            {/* 彈窗底部操作按鈕 */}
            <div className="px-5 py-4 border-t border-slate-100 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm transition"
              >
                {t('close')}
              </button>
              <button
                type="button"
                onClick={handlePrintClinicalReport}
                className="px-6 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 active:scale-95 text-white font-bold text-sm shadow-md transition flex items-center gap-2"
              >
                <Printer size={18} />
                <span>{uiText.printNow}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 自訂刪除確認彈窗 */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-sm p-6 shadow-2xl border border-rose-100 text-center animate-[fadeIn_0.2s_ease-out]">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 border border-rose-100 flex items-center justify-center mx-auto mb-3">
              <Trash2 size={24} />
            </div>
            <h3 className="text-lg font-extrabold text-slate-900">{uiText.confirmDelTitle}</h3>
            <div className="mt-3 p-3 bg-slate-50 rounded-2xl border border-slate-100 text-left">
              <div className="text-sm font-bold text-slate-800 truncate">{deleteTarget.item}</div>
              <div className="text-xs text-rose-500 font-medium truncate mt-0.5">{deleteTarget.symptoms}</div>
            </div>
            <p className="text-xs text-slate-500 mt-3 mb-5">{uiText.confirmDelDesc}</p>
            <div className="flex gap-3">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition disabled:opacity-50"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={confirmDelete}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl shadow-sm transition disabled:opacity-50"
              >
                {isDeleting ? '...' : uiText.confirmDelBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 原有兩欄式內容區 */}
      <div className="flex flex-col md:flex-row gap-6">
        <div className="flex-1 flex flex-col gap-6">
          <div className="bg-white p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100">
            <div className="border-b border-slate-100 pb-3 mb-4">
              <h2 className="text-lg font-extrabold text-slate-900">📝 {t('addLog')}</h2>
            </div>
            <form onSubmit={addLog} className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">{t('logItem')}</label>
                <div className="flex gap-2">
                  <input required type="text" placeholder={t('f4_item_ph')} value={item} onChange={e => setItem(e.target.value)} className="w-full bg-slate-50/80 focus:bg-white border border-slate-200 p-3 rounded-xl focus:border-violet-500 focus:ring-2 focus:ring-violet-200 outline-none transition" />
                  <MicButton onResult={(text) => setItem(prev => prev ? prev + ' ' + text : text)} />
                </div>
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">{t('logSymptoms')}</label>
                <div className="flex gap-2">
                  <input required type="text" placeholder={t('f4_symptom_ph')} value={symptoms} onChange={e => setSymptoms(e.target.value)} className="w-full bg-slate-50/80 focus:bg-white border border-slate-200 p-3 rounded-xl focus:border-violet-500 focus:ring-2 focus:ring-violet-200 outline-none transition" />
                  <MicButton onResult={(text) => setSymptoms(prev => prev ? prev + ' ' + text : text)} />
                </div>
              </div>
              <button type="submit" className="w-full bg-violet-600 hover:bg-violet-700 text-white font-bold py-3 rounded-xl shadow-sm transition">{t('addLog')}</button>
            </form>
          </div>

          <div className="bg-white p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 flex-1">
            <div className="mb-4">
              <h3 className="font-extrabold text-lg text-slate-900">{t('f4_history')}</h3>
              <ArSub k="f4_history" className="text-xs text-slate-400 font-normal mt-0.5 block text-left" />
            </div>
            <div className="max-h-72 overflow-y-auto space-y-3 pr-1">
              {logs.length === 0 ? (
                <div className="text-center text-sm text-slate-400 py-8 bg-slate-50/70 rounded-2xl border border-dashed border-slate-200">
                  {uiText.emptyHint}
                </div>
              ) : logs.map((l) => (
                <div key={l.id || l.timestamp} className="bg-slate-50/80 p-4 rounded-2xl border border-slate-100 hover:bg-slate-100/70 transition">
                  {editingId === l.id ? (
                    <div className="space-y-2.5">
                      <input
                        type="text"
                        value={editItem}
                        onChange={e => setEditItem(e.target.value)}
                        placeholder={t('logItem')}
                        className="w-full bg-white border border-violet-300 px-3 py-2 rounded-xl text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-violet-200"
                      />
                      <input
                        type="text"
                        value={editSymptoms}
                        onChange={e => setEditSymptoms(e.target.value)}
                        placeholder={t('logSymptoms')}
                        className="w-full bg-white border border-violet-300 px-3 py-2 rounded-xl text-sm text-slate-700 outline-none focus:ring-2 focus:ring-violet-200"
                      />
                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={cancelEdit}
                          className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-bold flex items-center gap-1 transition"
                        >
                          <X size={14} /> {t('cancel')}
                        </button>
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() => saveEdit(l.id)}
                          className="px-3.5 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold flex items-center gap-1 shadow-sm transition disabled:opacity-50"
                        >
                          <Check size={14} /> {isUpdating ? '...' : uiText.save}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-slate-800 break-words">{l.item}</div>
                        <div className="text-xs text-rose-500 font-medium break-words mt-0.5">{l.symptoms}</div>
                        <div className="text-[11px] text-slate-400 mt-1.5">
                          {new Date(l.timestamp).toLocaleString(lang === 'zh-TW' ? 'zh-TW' : 'en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEdit(l)}
                          title={uiText.edit}
                          aria-label={uiText.edit}
                          className="p-2 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-violet-600 hover:border-violet-200 hover:bg-violet-50 transition shadow-sm"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(l)}
                          title={uiText.del}
                          aria-label={uiText.del}
                          className="p-2 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition shadow-sm"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex-1 flex flex-col gap-6">
          <div className="bg-white p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100">
            <div className="mb-4">
              <h3 className="font-extrabold text-lg text-slate-900">{t('f4_chart_title')}</h3>
              <ArSub k="f4_chart_title" className="text-xs text-slate-400 font-normal mt-0.5 block text-left" />
            </div>
            {chartData.length > 0 ? (
              <div className="h-48 w-full"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}><XAxis dataKey="name" tick={{ fontSize: 12 }} /><YAxis allowDecimals={false} tick={{ fontSize: 12 }} /><Tooltip cursor={{ fill: '#f1f5f9' }} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgb(0 0 0 / 0.08)' }} /><Bar dataKey="count" fill="#8b5cf6" radius={[6, 6, 0, 0]}>{chartData.map((entry, index) => <Cell key={`cell-${index}`} fill={['#8b5cf6', '#a78bfa', '#c4b5fd', '#ddd6fe', '#ede9fe'][index % 5]} />)}</Bar></BarChart></ResponsiveContainer></div>
            ) : <div className="h-48 flex items-center justify-center text-slate-400 text-sm font-bold">{t('f4_no_data')}</div>}
          </div>
          <div className="bg-white p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 flex-1 flex flex-col">
            <div className="border-b border-slate-100 pb-3 mb-4">
              <h2 className="text-xl font-extrabold text-slate-900">🧠 {t('analyzeLog')}</h2>
              <ArSub k="analyzeLog" className="text-xs text-slate-400 font-normal mt-0.5 block text-left" />
            </div>
            <button onClick={runAnalysis} disabled={isAnalyzing || logs.length === 0} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 rounded-xl shadow-sm mb-5 disabled:opacity-50 transition">{isAnalyzing ? t('f4_analyzing') : t('f4_generate')}</button>
            <div className="flex-1 bg-indigo-50/40 border border-indigo-100 rounded-2xl p-5 overflow-y-auto min-h-[200px]">
              {analysis ? (
                <>
                  <div className="text-base text-slate-800 whitespace-pre-wrap leading-relaxed">{analysis}</div>
                  <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
                    <button onClick={() => handleSendToLine(`📊 異起舒膚｜DermaCare 趨勢分析報告:\n\n${analysis}`)} className="flex-1 bg-[#06C755] hover:bg-[#05b34c] text-white font-bold py-3 rounded-xl shadow-sm transition flex items-center justify-center gap-2">
                      {t('send_line')}
                    </button>
                    <button type="button" onClick={() => setShowReportModal(true)} className="flex-1 bg-teal-600 hover:bg-teal-700 text-white font-bold py-3 rounded-xl shadow-sm transition flex items-center justify-center gap-2">
                      <FileText size={18} /> {uiText.printNow}
                    </button>
                  </div>
                </>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-slate-400 space-y-3"><span className="text-4xl">📊</span><p className="text-sm font-bold">{t('f4_click_analyze')}</p></div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const F5EnvironmentView = () => {
  const { baseUser, appUser, db, appId, profile, lang, t, handleSendToLine, showToast, addExp } = useAppContext();
  const [temp, setTemp] = useState(25); const [humidity, setHumidity] = useState(75);
  const [isCelsius, setIsCelsius] = useState(true); 
  const [cleanData, setCleanData] = useState({ pillow: [], duvet: [], pad: [] });
  const [activeTab, setActiveTab] = useState('pillow');
  const [isExportingChart, setIsExportingChart] = useState(false);
  const chartContainerRef = useRef(null);

  const isZh = lang.startsWith('zh');

  useEffect(() => {
    if (!baseUser || !appUser) return;
    getDoc(doc(db, 'artifacts', appId, 'public', 'data', 'cleaning', appUser)).then(snap => {
      if (snap.exists()) {
        const d = snap.data(); const parsed = { pillow: [], duvet: [], pad: [] };
        ['pillow', 'duvet', 'pad'].forEach(k => {
          if (Array.isArray(d[k])) parsed[k] = d[k]; else if (d[k]) parsed[k] = [d[k]];
        });
        setCleanData(parsed);
      } else {
        const now = Date.now();
        setCleanData({ pillow: [now - 86400000 * 32, now - 86400000 * 16, now - 86400000 * 3], duvet: [now - 86400000 * 50, now - 86400000 * 22], pad: [] });
      }
    });
  }, [baseUser, appUser, db, appId]);

  const recordClean = async (type) => {
    const now = Date.now(); const currentArr = cleanData[type] || [];
    const newData = { ...cleanData, [type]: [...currentArr, now] };
    await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'cleaning', appUser), newData);
    setCleanData(newData); addExp(5); showToast(t('toast_clean_recorded'));
  };

  const typeConfig = { pillow: { label: t('pillow'), days: 14 }, duvet: { label: t('duvet'), days: 21 }, pad: { label: t('pad'), days: 28 } };
  const curConf = typeConfig[activeTab];
  const historyArr = cleanData[activeTab] || [];
  const lastClean = historyArr.length > 0 ? new Date(historyArr[historyArr.length - 1]) : null;
  const remain = lastClean ? curConf.days - Math.floor((Date.now() - lastClean.getTime()) / 86400000) : null;

  const chartData = [];
  for (let i = 1; i < historyArr.length; i++) {
    const prevDate = new Date(historyArr[i - 1]); const currDate = new Date(historyArr[i]);
    const diffDays = Math.floor((currDate.getTime() - prevDate.getTime()) / 86400000);
    chartData.push({
      date: `${currDate.getMonth() + 1}/${currDate.getDate()}`,
      fullDate: currDate.toISOString().slice(0, 10),
      days: diffDays
    });
  }

  const avgDays = chartData.length > 0
    ? (chartData.reduce((sum, item) => sum + item.days, 0) / chartData.length).toFixed(1)
    : null;

  // 📈 匯出高畫質折線圖（PNG，自動帶標題、平均間隔、建議週期與時間戳記，深色模式下也輸出清晰白底圖）
  const handleExportChartPNG = () => {
    if (chartData.length === 0) {
      showToast(isZh ? '至少需要 2 筆清洗紀錄才能匯出折線圖' : 'At least 2 cleaning records are needed to export the chart', 'error');
      return;
    }

    const svgEl = chartContainerRef.current?.querySelector('svg.recharts-surface')
      || chartContainerRef.current?.querySelector('svg');
    if (!svgEl) {
      showToast(isZh ? '找不到折線圖元件，請稍後再試' : 'Chart element not found', 'error');
      return;
    }

    setIsExportingChart(true);
    try {
      const rect = svgEl.getBoundingClientRect();
      const svgW = Math.max(Math.round(rect.width), 420);
      const svgH = Math.max(Math.round(rect.height), 200);

      const clonedSvg = svgEl.cloneNode(true);
      clonedSvg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clonedSvg.setAttribute('width', String(svgW));
      clonedSvg.setAttribute('height', String(svgH));
      clonedSvg.setAttribute('viewBox', `0 0 ${svgW} ${svgH}`);

      // 強制鎖定清晰字型與淺底高對比配色，不受目前深色模式影響
      const styleNode = document.createElementNS('http://www.w3.org/2000/svg', 'style');
      styleNode.textContent = `
        text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft JhengHei", "Noto Sans TC", sans-serif; }
        .recharts-cartesian-axis-tick-value { fill: #475569 !important; }
        .recharts-cartesian-grid line { stroke: #e2e8f0 !important; }
      `;
      clonedSvg.insertBefore(styleNode, clonedSvg.firstChild);

      const svgString = new XMLSerializer().serializeToString(clonedSvg);
      const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`;

      const img = new Image();
      img.onload = () => {
        const padX = 36;
        const headerH = 104;
        const footerH = 44;
        const outW = Math.max(svgW + padX * 2, 640);
        const outH = headerH + svgH + footerH;
        const dpr = 2; // 2x 高解析度輸出

        const canvas = document.createElement('canvas');
        canvas.width = outW * dpr;
        canvas.height = outH * dpr;
        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);

        // 純白背景與淺灰外框
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, outW, outH);
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, outW - 2, outH - 2);

        // 頂部青綠色醫療識別條
        ctx.fillStyle = '#0d9488';
        ctx.fillRect(0, 0, outW, 6);

        // 標題區
        const fontBase = '-apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft JhengHei", sans-serif';
        ctx.fillStyle = '#0f766e';
        ctx.font = `700 12px ${fontBase}`;
        ctx.fillText('異起舒膚｜DERMACARE • HOME ALLERGEN CARE', padX, 30);

        ctx.fillStyle = '#0f172a';
        ctx.font = `800 20px ${fontBase}`;
        const chartTitle = isZh
          ? `${curConf.label} — 防蟎清洗間隔趨勢圖`
          : `${curConf.label} — Cleaning Cycle Trend`;
        ctx.fillText(chartTitle, padX, 58);

        // 數據摘要列
        ctx.fillStyle = '#475569';
        ctx.font = `600 13px ${fontBase}`;
        const summaryLine = isZh
          ? `建議週期：${curConf.days} 天   |   平均間隔：${avgDays} 天   |   累計清潔：${historyArr.length} 次`
          : `Target: ${curConf.days} days   |   Average: ${avgDays} days   |   Total Logs: ${historyArr.length}`;
        ctx.fillText(summaryLine, padX, 82);

        // 分隔線
        ctx.strokeStyle = '#f1f5f9';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(padX, 94);
        ctx.lineTo(outW - padX, 94);
        ctx.stroke();

        // 置中繪製折線圖 SVG
        const offsetX = Math.round((outW - svgW) / 2);
        ctx.drawImage(img, offsetX, headerH, svgW, svgH);

        // 頁尾資訊
        const nowStr = new Date().toLocaleString(isZh ? 'zh-TW' : 'en-US', {
          year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
        });
        ctx.fillStyle = '#94a3b8';
        ctx.font = `500 11px ${fontBase}`;
        ctx.fillText(`User: ${profile?.username || appUser || '-'}`, padX, outH - 16);
        const rightText = isZh ? `匯出時間：${nowStr}` : `Exported: ${nowStr}`;
        const rightW = ctx.measureText(rightText).width;
        ctx.fillText(rightText, outW - padX - rightW, outH - 16);

        const dateTag = new Date().toISOString().slice(0, 10);
        const link = document.createElement('a');
        link.download = `DermaCare_${activeTab}_trend_${dateTag}.png`;
        link.href = canvas.toDataURL('image/png');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        setIsExportingChart(false);
        showToast(isZh ? '已匯出高畫質折線圖 (PNG)！' : 'Trend chart exported as PNG!');
      };

      img.onerror = () => {
        setIsExportingChart(false);
        showToast(isZh ? '圖片匯出失敗，請重試' : 'Failed to export PNG', 'error');
      };

      img.src = svgDataUrl;
    } catch (err) {
      setIsExportingChart(false);
      showToast(isZh ? '圖片匯出失敗，請重試' : 'Failed to export PNG', 'error');
    }
  };

  // 📊 匯出清洗間隔數據（CSV，相容 Excel 繁體中文）
  const handleExportChartCSV = () => {
    if (chartData.length === 0) {
      showToast(isZh ? '尚無足夠紀錄可匯出數據' : 'Not enough records to export CSV', 'error');
      return;
    }
    const header = isZh
      ? ['項目', '清潔日期', '距上次間隔(天)', '建議週期(天)', '狀態']
      : ['Item', 'Cleaning Date', 'Interval (Days)', 'Target Cycle (Days)', 'Status'];

    const rows = chartData.map(row => [
      curConf.label,
      row.fullDate,
      row.days,
      curConf.days,
      row.days > curConf.days ? (isZh ? '超過建議週期' : 'Overdue') : (isZh ? '符合週期' : 'On Track')
    ]);

    const csvText = '\uFEFF' + [header, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `DermaCare_${activeTab}_trend_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(isZh ? '已匯出防蟎數據表 (CSV)！' : 'Cleaning data exported as CSV!');
  };

  const shareToLine = () => {
    const text = `🏠 Home Status:\n🌡️ Temp ${temp}°C / Humid ${humidity}%\n👉 Wash: Pillow(${cleanData.pillow?.length ? 'Yes' : 'No'}) / Duvet(${cleanData.duvet?.length ? 'Yes' : 'No'}) / Pad(${cleanData.pad?.length ? 'Yes' : 'No'})`;
    handleSendToLine(text);
  };

  let envStatus = ''; let statusBg = '';
  if (humidity > 70) { envStatus = t('warningMold'); statusBg = 'bg-rose-50 text-rose-800 border-rose-200'; }
  else if (humidity >= 60 && temp >= 20 && temp <= 30) { envStatus = t('warningMite'); statusBg = 'bg-amber-50 text-amber-800 border-amber-200'; }
  else if (humidity < 40) { envStatus = t('warningDry'); statusBg = 'bg-yellow-50 text-yellow-800 border-yellow-200'; }
  else { envStatus = t('envSafe'); statusBg = 'bg-emerald-50 text-emerald-800 border-emerald-200'; }

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto flex flex-col gap-6">
      <div className="flex flex-col md:flex-row gap-6">
        <div className="flex-1 flex flex-col">
          <div className="mb-4">
            <h2 className="text-xl font-extrabold text-slate-900">{t('f5_calendar_title')}</h2>
            <ArSub k="f5_calendar_title" className="text-xs text-slate-400 font-normal mt-0.5 block text-left" />
          </div>
          <div className="flex gap-1.5 bg-slate-200/70 p-1 rounded-2xl mb-3">
            {['pillow', 'duvet', 'pad'].map(k => (
              <button key={k} onClick={() => setActiveTab(k)} className={`flex-1 py-2.5 px-2 text-xs sm:text-sm font-bold rounded-xl transition ${activeTab === k ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}> {typeConfig[k].label} </button>
            ))}
          </div>
          <div className="bg-white p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 flex-1 flex flex-col">
            {remain === null ? <div className="bg-slate-100 text-slate-600 p-4 rounded-2xl text-center font-bold">{t('f5_no_record')}</div> : remain >= 0 ? <div className="bg-emerald-50 text-emerald-800 border border-emerald-100 p-4 rounded-2xl text-center font-bold">{t('f5_days_left')}{remain}{t('f5_days')}</div> : <div className="bg-rose-50 text-rose-800 border border-rose-100 p-4 rounded-2xl animate-pulse text-center font-bold">{t('f5_overdue')}</div>}
            <button onClick={() => recordClean(activeTab)} className="mt-4 w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-xl shadow-sm transition">💦 {t('cleanedToday')} ({curConf.label})</button>

            <div className="mt-6 border-t border-slate-100 pt-4 flex-1">
              <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                <div>
                  <h3 className="font-bold text-slate-700 text-sm">{t('f5_chart_title')}{curConf.days}{t('f5_chart_title_end')}</h3>
                  <ArSub k="f5_chart_sub" className="text-xs text-slate-400 font-normal mt-0.5 block text-left" />
                  {avgDays !== null && (
                    <span className="inline-block mt-1 text-[11px] font-bold text-blue-600 bg-blue-50 border border-blue-100 px-2 py-0.5 rounded-full">
                      {isZh ? `平均間隔：${avgDays} 天` : `Avg: ${avgDays} days`}
                    </span>
                  )}
                </div>

                {/* 📥 匯出折線圖 PNG & CSV 按鈕 */}
                {chartData.length > 0 && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isExportingChart}
                      onClick={handleExportChartPNG}
                      className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 active:scale-95 text-white text-xs font-bold shadow-sm transition flex items-center gap-1 disabled:opacity-50"
                      title={isZh ? '下載高畫質折線圖 (PNG)' : 'Download Trend Chart (PNG)'}
                    >
                      <Download size={13} />
                      <span>{isExportingChart ? '...' : (isZh ? '匯出圖表' : 'PNG')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportChartCSV}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-700 border border-slate-200 text-xs font-bold transition flex items-center gap-1"
                      title={isZh ? '下載數據表格 (CSV)' : 'Download Data (CSV)'}
                    >
                      <FileText size={13} />
                      <span>CSV</span>
                    </button>
                  </div>
                )}
              </div>

              {chartData.length > 0 ? (
                <div ref={chartContainerRef} className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <Tooltip cursor={{ fill: '#f1f5f9' }} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgb(0 0 0 / 0.08)' }} />
                      <ReferenceLine y={curConf.days} stroke="#f43f5e" strokeDasharray="3 3" label={{ position: 'insideTopLeft', value: t('f5_target'), fill: '#f43f5e', fontSize: 10 }} />
                      <Line type="monotone" dataKey="days" name="Days" stroke="#2563eb" strokeWidth={3} dot={{ r: 4, fill: '#2563eb', strokeWidth: 2, stroke: '#fff' }} activeDot={{ r: 6 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-44 flex items-center justify-center text-slate-400 text-sm font-bold bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                  {historyArr.length === 1 ? t('f5_need_more_data') : t('f5_no_clean_record')}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex-1 flex flex-col">
          <div className="mb-4">
            <h2 className="text-xl font-extrabold text-slate-900">🌡️ {t('f5_envTitle')}</h2>
            <ArSub k="f5_envTitle" className="text-xs text-slate-400 font-normal mt-0.5 block text-left" />
          </div>
          <div className="bg-white p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 flex-1">
            <div className="mb-6">
              <div className="flex justify-between items-center mb-2">
                <label className="font-bold text-slate-700">{t('temp')}</label>
                <div className="flex items-center gap-1 bg-slate-100 rounded-xl p-1 border border-slate-200/80">
                  <span className={`px-2.5 py-0.5 rounded-lg text-xs transition-colors cursor-pointer ${isCelsius ? 'bg-white font-bold text-amber-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`} onClick={() => setIsCelsius(true)}>°C</span>
                  <span className={`px-2.5 py-0.5 rounded-lg text-xs transition-colors cursor-pointer ${!isCelsius ? 'bg-white font-bold text-amber-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`} onClick={() => setIsCelsius(false)}>°F</span>
                </div>
              </div>
              <div className="flex justify-end mb-2">
                <span className="text-amber-600 font-extrabold text-xl">
                  {isCelsius ? `${temp}°C` : `${(temp * 9 / 5 + 32).toFixed(1)}°F`}
                </span>
              </div>
              <input type="range" min="15" max="35" value={temp} onChange={e => setTemp(e.target.value)} className="w-full accent-amber-500" />
            </div>
            <div className="mb-6"><label className="flex justify-between font-bold text-slate-700 mb-2"><span>{t('humidity')}</span><span className="text-blue-600 text-xl font-extrabold">{humidity}%</span></label><input type="range" min="20" max="90" value={humidity} onChange={e => setHumidity(e.target.value)} className="w-full accent-blue-500" /></div>
            <div className={`p-4 mt-2 rounded-2xl border text-sm font-bold leading-relaxed transition-colors duration-300 ${statusBg}`}>{envStatus}</div>
          </div>
        </div>
      </div>
      <button onClick={shareToLine} className="w-full bg-[#06C755] hover:bg-[#05b34c] text-white font-bold py-4 rounded-2xl shadow-sm transition flex items-center justify-center gap-2">{t('send_line')}</button>
    </div>
  );
};

const F6GPSView = () => {
  const { profile, lang, t, handleSendToLine, addExp, showToast } = useAppContext();
  const [warning, setWarning] = useState('');
  const [loadingGPS, setLoadingGPS] = useState(false);
  const [weatherMock, setWeatherMock] = useState({ temp: '--', humid: '--', aqi: '--' });
  const [isCelsius, setIsCelsius] = useState(true); 
  const mapRef = useRef(null); const markersRef = useRef(null);

  useEffect(() => {
    let isMounted = true;
    const loadL = async () => {
      if (!document.getElementById('l-css')) { const l = document.createElement('link'); l.id='l-css'; l.rel='stylesheet'; l.href='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(l); }
      if (!window.L) { const s = document.createElement('script'); s.src='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'; s.async=true; document.head.appendChild(s); await new Promise(r=>s.onload=r); }
      if (!isMounted) return;
      const mc = document.getElementById('gps-map');
      if (window.L && !mapRef.current && mc) {
        try {
          mapRef.current = window.L.map('gps-map').setView([FALLBACK_COORDS.lat, FALLBACK_COORDS.lon], 13);
          window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(mapRef.current);
          markersRef.current = window.L.layerGroup().addTo(mapRef.current);
          // 開啟頁面時靜默預先定位至目前所在城市
          const initLoc = await getSmartLocation(false);
          if (isMounted && mapRef.current) {
            mapRef.current.setView([initLoc.lat, initLoc.lon], 13);
          }
        } catch(e) {}
      }
    };
    loadL();
    return () => { isMounted = false; if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; } };
  }, []);

  const processLoc = async (lat, lon) => {
    let mTemp = '--', mHumid = '--', mAqi = '--';
    try {
      const weatherRes = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m`);
      const aqiRes = await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=european_aqi`);
      if (weatherRes.ok && aqiRes.ok) {
        const weatherData = await weatherRes.json(); const aqiData = await aqiRes.json();
        mTemp = Math.round(weatherData.current.temperature_2m); mHumid = Math.round(weatherData.current.relative_humidity_2m); mAqi = Math.round(aqiData.current.european_aqi);
        setWeatherMock({ temp: mTemp, humid: mHumid, aqi: mAqi });
      } else throw new Error("API failed");
    } catch (e) {
      mTemp = Math.floor(Math.random()*15)+20; mHumid = Math.floor(Math.random()*40)+50; mAqi = Math.floor(Math.random()*100)+20;    
      setWeatherMock({temp: mTemp, humid: mHumid, aqi: mAqi});
    }
    
    if (mapRef.current && window.L) {
      mapRef.current.setView([lat, lon], 14);
      if (markersRef.current) markersRef.current.clearLayers(); else markersRef.current = window.L.layerGroup().addTo(mapRef.current);
      const userIcon = window.L.divIcon({html:'<div style="font-size:24px; filter: drop-shadow(0px 2px 2px rgba(0,0,0,0.4));">📍</div>', className:'', iconSize:[24,24], iconAnchor:[12,24]});
      window.L.marker([lat, lon], {icon: userIcon}).bindPopup(`<b>Location</b>`).addTo(markersRef.current);
    }
    const prompt = `Coord:${lat},${lon}. Profile:${JSON.stringify(profile)}. (Atopic:${profile?.atopicDermatitis}). Temp:${mTemp}, Humid:${mHumid}, AQI:${mAqi}. Format: 1.🌍【Location】 2.🚨【Alert】(Mention skin if atopic) 3.🎒【Advice】. Language:${lang}`;
    try { setWarning(await callGemini(prompt)); addExp(5); } catch(e) { showToast(e.message, 'error'); }
    setLoadingGPS(false);
  };

    const getLoc = async () => {
    setLoadingGPS(true); setWarning('');
    const { lat, lon } = await getSmartLocation(true);
    await processLoc(lat, lon);
  };

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto flex flex-col lg:flex-row gap-6">
      <div className="flex-1 flex flex-col gap-4">
        <div className="bg-white p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100">
          <div className="flex justify-between items-center mb-4">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">{t('f6_map_title')}</h2>
              <ArSub k="f6_map_title" className="text-xs text-slate-400 font-normal mt-0.5 block text-left" />
            </div>
            <button onClick={getLoc} disabled={loadingGPS} className={`text-white px-4 py-2 rounded-xl font-bold transition-all duration-300 ${loadingGPS ? 'bg-sky-400 opacity-70 cursor-wait' : 'bg-sky-600 hover:bg-sky-700 shadow-sm'}`}>
              {loadingGPS ? t('f4_analyzing') : t('f6_click_locate')}
            </button>
          </div>
          <div className="relative w-full h-64 md:h-80 rounded-2xl bg-slate-100 border border-slate-200 overflow-hidden"><div id="gps-map" className="w-full h-full z-0"></div></div>
        </div>
        <div className="grid grid-cols-3 gap-4">
          <div className="bg-white p-4 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 text-center flex flex-col items-center justify-center">
            <div className="w-full flex justify-between items-center mb-1">
               <span className="text-xs sm:text-sm font-bold text-slate-500">{t('temp')}</span>
               <div className="flex items-center gap-0.5 bg-slate-100 rounded-lg p-0.5 border border-slate-200">
                  <span className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer transition-colors ${isCelsius ? 'bg-white font-bold text-amber-600 shadow-sm' : 'text-slate-400'}`} onClick={() => setIsCelsius(true)}>°C</span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer transition-colors ${!isCelsius ? 'bg-white font-bold text-amber-600 shadow-sm' : 'text-slate-400'}`} onClick={() => setIsCelsius(false)}>°F</span>
               </div>
            </div>
            <span className="font-black text-2xl text-slate-800 mt-2">{weatherMock.temp === '--' ? '--' : (isCelsius ? `${weatherMock.temp}°C` : `${(weatherMock.temp * 9/5 + 32).toFixed(1)}°F`)}</span>
          </div>
          <div className="bg-white p-4 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 text-center flex flex-col items-center justify-center"><span className="text-xs sm:text-sm font-bold text-slate-500 mb-1">{t('humid')}</span><span className="font-black text-2xl text-slate-800">{weatherMock.humid}{weatherMock.humid !== '--' ? '%' : ''}</span></div>
          <div className="bg-white p-4 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 text-center flex flex-col items-center justify-center"><span className="text-xs sm:text-sm font-bold text-slate-500 mb-1">{t('aqi')}</span><span className="font-black text-2xl text-slate-800">{weatherMock.aqi}</span></div>
        </div>
      </div>
      <div className="flex-1">
        <div className="bg-white p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 h-full">
          <div className="mb-4 border-b border-slate-100 pb-3">
            <h2 className="text-xl font-extrabold text-slate-900">🛡️ {t('f6_title')}</h2>
            <ArSub k="f6_title" className="text-xs text-slate-400 font-normal mt-0.5 block text-left" />
          </div>
          <div className="overflow-y-auto min-h-[300px]">
            {loadingGPS ? <p className="animate-pulse font-bold text-slate-500">{t('f4_analyzing')}</p> : warning ? <><div className="text-base text-slate-700 leading-relaxed whitespace-pre-wrap">{warning}</div><button onClick={() => handleSendToLine(`📍 異起舒膚｜DermaCare 在地環境預警:\n\n${warning}`)} className="mt-6 w-full bg-[#06C755] hover:bg-[#05b34c] text-white font-bold py-3 rounded-xl shadow-sm transition flex justify-center items-center gap-2">{t('send_line')}</button></> : <p className="font-bold text-slate-400">{t('f6_click_locate')}</p>}
          </div>
        </div>
      </div>
    </div>
  );
};

const F7EmergencyView = () => {
  const { profile, lang, t, handleSendToLine, addExp, showToast } = useAppContext();
  const [item, setItem] = useState(''); const [symptoms, setSymptoms] = useState('');
  const [advice, setAdvice] = useState('');
  const [docMessage, setDocMessage] = useState(null);
  const [isGeneratingDoc, setIsGeneratingDoc] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loadingAdvice, setLoadingAdvice] = useState(false);
  const [loadingMap, setLoadingMap] = useState(false);
  const mapRef = useRef(null); const markersRef = useRef(null);

  useEffect(() => {
    let isMounted = true;
    const loadL = async () => {
      if (!document.getElementById('l-css')) { const l = document.createElement('link'); l.id='l-css'; l.rel='stylesheet'; l.href='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(l); }
      if (!window.L) { const s = document.createElement('script'); s.src='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'; s.async=true; document.head.appendChild(s); await new Promise(r=>s.onload=r); }
      if (!isMounted) return;
      const mc = document.getElementById('emergency-map');
      if (window.L && !mapRef.current && mc) {
        try {
          mapRef.current = window.L.map('emergency-map').setView([FALLBACK_COORDS.lat, FALLBACK_COORDS.lon], 13);
          window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(mapRef.current);
          markersRef.current = window.L.layerGroup().addTo(mapRef.current);
          const initLoc = await getSmartLocation(false);
          if (isMounted && mapRef.current) {
            mapRef.current.setView([initLoc.lat, initLoc.lon], 13);
          }
        } catch(e) {}
      }
    };
    loadL();
    return () => { isMounted = false; if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; } };
  }, []);

  const getEmergencyAdvice = async (e) => {
    e.preventDefault(); if (!item || !symptoms) return;
    setLoadingAdvice(true);
    const prompt = `User Profile: ${JSON.stringify(profile)}. Exposed to: ${item}. Symptoms: ${symptoms}. Provide emergency first aid advice. Add disclaimer to call 911 if severe. Format: 1.🚨【Assess】 2.🩹【Action】 3.🚫【Avoid】. Language: ${lang}`;
    try { setAdvice(await callGemini(prompt)); addExp(5); } catch(e) { showToast(e.message, 'error'); }
    setLoadingAdvice(false);
  };

  // 🛰️ 智慧定位生成多語就醫卡
  const generateDoctorMessage = async () => {
    if (!item || !symptoms) { showToast(t('errRequiredField'), 'error'); return; }
    setIsGeneratingDoc(true); setDocMessage(null); setIsPlaying(false);
    
    const processLoc = async (lat, lon) => {
      const suspected = profile?.suspectedAllergy ? `(Suspected: ${profile.suspectedAllergy})` : '';
      const userAllergies = `Air: ${profile?.airAllergy?.join(',')}, Food: ${profile?.foodAllergy?.join(',')}, Cosmetics: ${profile?.cosmeticAllergy?.join(',')}. Custom: ${profile?.customAirAllergy}, ${profile?.customFoodAllergy}, ${profile?.customCosmeticAllergy}. ${suspected}`;
      const prompt = `You are a medical translator. GPS: ${lat}, ${lon}. Allergies: ${userAllergies}. Exposed to: ${item}. Symptoms: ${symptoms}. Identify the primary official language at GPS. Draft an urgent message for a local doctor. Return ONLY JSON: {"localLangCode": "BCP-47 code (e.g. 'ja-JP', 'en-US')", "localLangName": "Language name", "messageLocal": "Translated message", "messageUser": "Message in ${lang}"}`;

      try {
        let resText = await callGemini(prompt, "Return valid JSON");
        setDocMessage(JSON.parse(cleanJSON(resText))); addExp(10);
      } catch (e) { showToast(t('toast_doc_gen_failed'), 'error'); }
      setIsGeneratingDoc(false);
    };

    const { lat, lon } = await getSmartLocation(true);
    await processLoc(lat, lon);
  };

  const playAudio = () => {
    if (!docMessage?.messageLocal || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(docMessage.messageLocal);
    utterance.lang = docMessage.localLangCode; utterance.rate = 0.9;
    utterance.onend = () => setIsPlaying(false); utterance.onerror = () => setIsPlaying(false);
    setIsPlaying(true); window.speechSynthesis.speak(utterance);
  };

  const stopAudio = () => { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); setIsPlaying(false); };

  // 🛰️ 智慧定位搜尋鄰近醫療院所
  const locateHospitals = async () => {
    setLoadingMap(true);
    const processLoc = async (lat, lon) => {
      if (mapRef.current && window.L) {
        mapRef.current.setView([lat, lon], 13);
        if (markersRef.current) markersRef.current.clearLayers(); else markersRef.current = window.L.layerGroup().addTo(mapRef.current);
        const userIcon = window.L.divIcon({html:'<div style="font-size:24px; filter: drop-shadow(0px 2px 2px rgba(0,0,0,0.5));">📍</div>', className:'', iconSize:[24,24], iconAnchor:[12,24]});
        window.L.marker([lat, lon], {icon: userIcon}).bindPopup(`<b>Your Location</b>`).addTo(markersRef.current);
        const hospIcon = window.L.divIcon({html:'<div style="font-size:24px; filter: drop-shadow(0px 2px 2px rgba(0,0,0,0.3));">🚑</div>', className:'', iconSize:[24,24], iconAnchor:[12,12], popupAnchor:[0,-12]});
        
        let foundOSM = false;
        try {
          const query = `[out:json];nwr["amenity"~"hospital|clinic"](around:5000,${lat},${lon});out center;`;
          const res = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: `data=${encodeURIComponent(query)}` });
          if (res.ok) {
            const data = await res.json();
            if (data.elements && data.elements.length > 0) {
              foundOSM = true;
              data.elements.forEach(el => {
                const hLat = el.lat || el.center?.lat, hLon = el.lon || el.center?.lon;
                const name = el.tags?.name || 'Medical Facility';
                if(hLat && hLon) window.L.marker([hLat,hLon], {icon: hospIcon}).bindPopup(`<b>🚑 ${name}</b><br><a href="https://www.google.com/maps/dir/?api=1&origin=${lat},${lon}&destination=${hLat},${hLon}" target="_blank">Navigate</a>`).addTo(markersRef.current);
              });
            }
          }
        } catch(e) {}

        if (!foundOSM) {
          showToast('⚠️ Demo Medical Network Enabled.', 'success');
          const mockHospitals = [
            { name: "Local Medical Center", lat: lat + 0.015, lon: lon + 0.012 }, { name: "Health Care Clinic", lat: lat - 0.008, lon: lon - 0.018 }, { name: "Emergency ER", lat: lat + 0.010, lon: lon - 0.005 }
          ];
          mockHospitals.forEach(h => window.L.marker([h.lat, h.lon], {icon: hospIcon}).bindPopup(`<b>🚑 ${h.name}</b><br><a href="https://www.google.com/maps/dir/?api=1&origin=${lat},${lon}&destination=${h.lat},${h.lon}" target="_blank">Navigate</a>`).addTo(markersRef.current));
        }
      }
      setLoadingMap(false);
    };

    const { lat, lon } = await getSmartLocation(true);
    await processLoc(lat, lon);
  };

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto pb-12">
      <div className="text-center mb-8">
        <h2 className="text-2xl sm:text-3xl font-extrabold text-rose-600">{t('f7_title')}</h2>
        <ArSub k="f7_title" className="text-sm sm:text-base text-rose-400 font-semibold mt-1 block" />
      </div>
      <div className="flex flex-col lg:flex-row gap-6">
        <div className="flex-1 flex flex-col gap-4">
          <div className="bg-white p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-rose-100 flex flex-col h-full">
            <div className="border-b border-slate-100 pb-3 mb-4">
              <h3 className="text-xl font-extrabold text-rose-700">{t('f7_assessment')}</h3>
              <ArSub k="f7_assessment" className="text-xs text-rose-400 font-normal mt-0.5 block text-left" />
            </div>
            <form onSubmit={getEmergencyAdvice} className="space-y-4 mb-6">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">{t('f7_item_label')}</label>
                <div className="flex gap-2">
                  <input required type="text" placeholder="e.g. Seafood" value={item} onChange={e=>setItem(e.target.value)} className="w-full bg-slate-50/80 focus:bg-white border border-slate-200 p-3 rounded-xl focus:border-rose-500 focus:ring-2 focus:ring-rose-200 outline-none transition" />
                  <MicButton onResult={(text) => setItem(prev => prev ? prev + ' ' + text : text)} />
                </div>
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">{t('f7_symptoms_label')}</label>
                <div className="flex gap-2">
                  <input required type="text" placeholder="e.g. Skin rash" value={symptoms} onChange={e=>setSymptoms(e.target.value)} className="w-full bg-slate-50/80 focus:bg-white border border-slate-200 p-3 rounded-xl focus:border-rose-500 focus:ring-2 focus:ring-rose-200 outline-none transition" />
                  <MicButton onResult={(text) => setSymptoms(prev => prev ? prev + ' ' + text : text)} />
                </div>
              </div>
              <button type="submit" disabled={loadingAdvice} className="w-full bg-rose-600 hover:bg-rose-700 text-white font-bold py-3 rounded-xl shadow-sm transition disabled:opacity-50">{loadingAdvice ? t('f4_analyzing') : t('f7_get_advice')}</button>
            </form>
            <div className="flex-1 bg-slate-50/80 rounded-2xl p-5 overflow-y-auto border border-slate-100 min-h-[200px] max-h-[300px]">
              {advice ? <div className="text-slate-800 whitespace-pre-wrap leading-relaxed text-[15px]">{advice}</div> : <div className="h-full flex items-center justify-center text-rose-300 flex-col space-y-3"><span className="text-5xl">🩺</span><span className="font-bold text-sm text-center text-slate-400">{t('f7_input_hint')}</span></div>}
            </div>
            <div className="mt-4 border-t border-slate-100 pt-4">
              <button onClick={generateDoctorMessage} disabled={isGeneratingDoc || !item || !symptoms} className="w-full bg-amber-500 hover:bg-amber-600 text-white font-bold py-3 rounded-xl shadow-sm transition disabled:opacity-50 flex items-center justify-center gap-2">
                {isGeneratingDoc ? <span className="animate-pulse">{t('translating_gps')}</span> : t('f7_gen_doc_msg')}
              </button>
            </div>
            {docMessage && (
              <div className="mt-4 bg-amber-50/70 border border-amber-200 rounded-2xl p-5 shadow-sm animate-[fadeIn_0.5s_ease-out]">
                <div className="flex justify-between items-center border-b border-amber-200/70 pb-2 mb-3">
                  <div>
                    <h3 className="font-bold text-amber-900 text-lg">{t('f7_doc_card_title')}</h3>
                    <ArSub k="f7_doc_card_title" className="text-xs text-amber-700/80 font-normal mt-0.5 block text-left" />
                  </div>
                  <span className="bg-amber-200/80 text-amber-900 text-xs font-bold px-2.5 py-1 rounded-full">📍 {docMessage.localLangName}</span>
                </div>
                <div className="mb-4 text-xl font-bold text-slate-800 leading-relaxed whitespace-pre-wrap">{docMessage.messageLocal}</div>
                <div className="text-sm text-slate-500 mb-4 whitespace-pre-wrap border-l-4 border-amber-300 pl-3">( {docMessage.messageUser} )</div>
                <button onClick={isPlaying ? stopAudio : playAudio} className={`w-full text-white font-bold py-3 rounded-xl shadow-sm transition flex justify-center items-center gap-2 ${isPlaying ? 'bg-rose-500 hover:bg-rose-600 animate-pulse' : 'bg-[#06C755] hover:bg-[#05b34c]'}`}>{isPlaying ? t('f7_stop_audio') : t('f7_play_audio')}</button>
              </div>
            )}
          </div>
        </div>
        <div className="flex-1 flex flex-col gap-4">
          <div className="bg-white p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 h-[600px] flex flex-col">
            <div className="flex justify-between items-center mb-4 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-xl font-extrabold text-slate-900">{t('f7_map_title')}</h3>
                <ArSub k="f7_map_title" className="text-xs text-slate-400 font-normal mt-0.5 block text-left" />
              </div>
              <button onClick={locateHospitals} disabled={loadingMap} className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-4 py-2 rounded-xl text-sm transition shadow-sm flex items-center gap-2 disabled:opacity-50">{loadingMap ? t('f7_searching') : t('f7_locate_hospitals')}</button>
            </div>
            <div className="relative w-full flex-1 rounded-2xl overflow-hidden bg-slate-100 border border-slate-200">
              <div id="emergency-map" className="w-full h-full z-0"></div>
              {!loadingMap && !markersRef.current?.getLayers().length && <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-slate-100/80 text-slate-500 font-bold p-4 text-center"><p>{t('f7_click_locate_hospitals')}</p></div>}
            </div>
            <p className="text-xs text-slate-400 mt-3 text-center">{t('f7_map_hint')}</p>
          </div>
        </div>
      </div>
    </div>
  );
};

/* 🧭 異位性皮膚炎專屬模組 1：行程足跡與誘因追蹤（極簡好記版：自動帶入環境、彈窗拍菜單、兩頁清爽切換） */
const ADF1FootprintView = () => {
  const {
    baseUser, appUser, db, appId, profile, setProfile, lang, t, tColor,
    setView, setActiveTab, showToast, addExp, handleSendToLine
  } = useAppContext();

  const isZh = lang.startsWith('zh');
  const formatLocalDateTime = (ms = Date.now()) => {
    const d = new Date(ms);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const QUICK_PLACES = isZh
    ? ['🏠 居家', '🏫 學校', '🍽️ 餐廳', '🌳 戶外']
    : ['🏠 Home', '🏫 School', '🍽️ Dining', '🌳 Outdoor'];

  const DEFAULT_WATCHLIST = isZh
    ? ['海鮮甲殼類', '花生堅果', '牛奶乳製品', '雞蛋', '辛辣油炸', '人工香料／色素']
    : ['Seafood', 'Peanuts & Nuts', 'Dairy / Milk', 'Eggs', 'Spicy / Fried', 'Artificial Additives'];

  const ui = {
    title: t('ad_m1_title'),
    tabLog: isZh ? '快速記錄' : 'Quick Log',
    tabClues: isZh ? '誘因線索' : 'Trigger Clues',
    placeLabel: isZh ? '去了哪裡？' : 'Where did you go?',
    placePh: isZh ? '輸入地點（例如：百貨公司、公園）' : 'Enter place (e.g. Mall, Park)',
    dietLabel: isZh ? '吃了什麼？' : 'What did you eat?',
    dietPh: isZh ? '輸入餐食或點心（例如：海鮮粥、牛奶）' : 'Enter meal or snack (e.g. Seafood, Milk)',
    scanMenuBtn: isZh ? '拍菜單' : 'Scan Menu',
    statusLabel: isZh ? '皮膚狀態' : 'Skin Status',
    statusOk: isZh ? '穩定無異狀' : 'Calm / No Flare',
    statusFlare: isZh ? '有發癢／紅腫' : 'Itchy / Flare',
    moreToggle: isZh ? '調整時間或補充備註' : 'Adjust time or add note',
    saveBtn: isZh ? '儲存這筆足跡' : 'Save Footprint',
    updateBtn: isZh ? '更新這筆紀錄' : 'Update Entry',
    timelineTitle: isZh ? '足跡時間軸' : 'Timeline',
    filterAll: isZh ? '全部' : 'All',
    filterFlare: isZh ? '僅看發作' : 'Flares Only',
    emptyList: isZh ? '還沒有紀錄喔！填一下「去哪裡」或「吃什麼」，按儲存就能輕鬆記一筆。' : 'No records yet. Just enter a place or meal and tap Save!',
    insufficientTitle: isZh ? '尚無法判斷' : 'Unable to Determine Yet',
    insufficientDesc: isZh
      ? '目前伴隨發作的足跡少於 3 筆，為避免以偏概全，系統暫不推論。累積至少 3 筆發作關聯紀錄（或「發作快照」前後 24 小時內的足跡）後，系統將自動整理可能線索。'
      : 'Fewer than 3 flare-linked records so far. To avoid misleading results, log at least 3 flare-linked entries to see recurring clues.',
    aiClueBtn: isZh ? 'AI 整理反覆出現的線索' : 'AI Organize Recurring Clues',
    aiClueLoading: isZh ? '正在交叉比對場所、飲食與環境...' : 'Cross-referencing places, diet & weather...',
    disclaimer: isZh
      ? '醫療界線聲明：系統與 AI 僅協助整理發作前後反覆同時出現的場所、飲食與環境線索，不直接判定真正過敏原，亦不取代專業醫師診斷。'
      : 'Medical Boundary Notice: This system only organizes recurring place, diet, and environmental clues and does not diagnose true allergens or replace professional medical care.'
  };

  // 只保留 2 個清爽主分頁：快速記錄 / 誘因線索
  const [subTab, setSubTab] = useState('log'); // 'log' | 'clues'
  const [records, setRecords] = useState([]);
  const [adFlares, setAdFlares] = useState([]);
  const [loadingRecs, setLoadingRecs] = useState(false);

  // 極簡表單狀態
  const [place, setPlace] = useState('');
  const [diet, setDiet] = useState('');
  const [hasFlare, setHasFlare] = useState(false);
  const [itchLevel, setItchLevel] = useState(5);
  const [matchedFlags, setMatchedFlags] = useState([]);
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [occurredAt, setOccurredAt] = useState(() => formatLocalDateTime());
  const [note, setNote] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  // 背景自動抓取環境（溫濕度與 AQI，不需手動填三格）
  const [envData, setEnvData] = useState({ temp: null, humidity: null, aqi: null });
  const [coords, setCoords] = useState(null);
  const [fetchingEnv, setFetchingEnv] = useState(false);

  // 時間軸篩選與刪除確認
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'flare'
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // 外食菜單快篩彈窗（按「拍菜單」才打開，不佔主畫面版面）
  const [showMenuModal, setShowMenuModal] = useState(false);
  const [showWatchEditor, setShowWatchEditor] = useState(false);
  const [watchlist, setWatchlist] = useState(() => {
    if (Array.isArray(profile?.adWatchIngredients) && profile.adWatchIngredients.length > 0) {
      return profile.adWatchIngredients;
    }
    return isZh ? ['海鮮甲殼類', '花生堅果', '牛奶乳製品', '辛辣油炸'] : ['Seafood', 'Peanuts & Nuts', 'Dairy / Milk', 'Spicy / Fried'];
  });
  const [customWatchInput, setCustomWatchInput] = useState('');
  const [menuImageSrc, setMenuImageSrc] = useState(null);
  const [manualDishInput, setManualDishInput] = useState('');
  const [isAnalyzingMenu, setIsAnalyzingMenu] = useState(false);
  const [menuResult, setMenuResult] = useState(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [streamTick, setStreamTick] = useState(0);
  const menuFileInputRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  // AI 誘因線索
  const [aiClueReport, setAiClueReport] = useState('');
  const [isAnalyzingClues, setIsAnalyzingClues] = useState(false);

  // 載入紀錄與發作快照
  useEffect(() => {
    if (!baseUser || !appUser) return;
    let mounted = true;
    setLoadingRecs(true);
    Promise.all([
      getDocs(query(collection(db, 'artifacts', appId, 'public', 'data', 'ad_footprints'))),
      getDocs(query(collection(db, 'artifacts', appId, 'public', 'data', 'ad_flares'))).catch(() => ({ docs: [] }))
    ])
      .then(([fpSnap, flareSnap]) => {
        if (!mounted) return;
        const fpList = fpSnap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((d) => d.username === appUser)
          .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        setRecords(fpList);

        const flareList = (flareSnap.docs || [])
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((d) => d.username === appUser);
        setAdFlares(flareList);
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoadingRecs(false);
      });
    return () => { mounted = false; };
  }, [baseUser, appUser, db, appId]);

  useEffect(() => {
    if (Array.isArray(profile?.adWatchIngredients) && profile.adWatchIngredients.length > 0) {
      setWatchlist(profile.adWatchIngredients);
    }
  }, [profile?.adWatchIngredients]);

  // 進入畫面時背景靜默抓取所在地溫濕度與 AQI（使用者免操作）
  const refreshAmbientEnv = async (useGps = false, notify = false) => {
    setFetchingEnv(true);
    try {
      const loc = await getSmartLocation(useGps);
      setCoords({ lat: loc.lat, lon: loc.lon });
      const [wRes, aRes] = await Promise.all([
        fetch(`https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&current=temperature_2m,relative_humidity_2m`),
        fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${loc.lat}&longitude=${loc.lon}&current=european_aqi`)
      ]);
      if (wRes.ok && aRes.ok) {
        const wData = await wRes.json();
        const aData = await aRes.json();
        setEnvData({
          temp: Math.round(wData.current.temperature_2m),
          humidity: Math.round(wData.current.relative_humidity_2m),
          aqi: Math.round(aData.current.european_aqi)
        });
        if (notify) showToast(isZh ? '已更新目前環境溫濕度與空品！' : 'Updated local weather & AQI!');
      }
    } catch (e) {
      if (notify) showToast(isZh ? '暫時無法取得即時氣象' : 'Weather temporarily unavailable', 'error');
    }
    setFetchingEnv(false);
  };

  useEffect(() => {
    refreshAmbientEnv(false, false);
  }, []);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => () => stopCamera(), []);

  useEffect(() => {
    if (cameraOpen && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [cameraOpen, streamTick]);

  const openMenuCamera = async () => {
    setMenuResult(null);
    setMenuImageSrc(null);
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = mediaStream;
      setCameraOpen(true);
      setStreamTick(Date.now());
    } catch (e) {
      showToast(t('toast_camera_error'), 'error');
      setCameraOpen(false);
    }
  };

  const captureMenuPhoto = () => {
    if (!videoRef.current || !canvasRef.current || !streamRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    stopCamera();
    setMenuImageSrc(dataUrl);
    analyzeMenuInput(dataUrl, null);
  };

  const handleMenuFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setMenuImageSrc(ev.target.result);
      analyzeMenuInput(ev.target.result, null);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const saveWatchlist = async (nextList) => {
    setWatchlist(nextList);
    if (!baseUser || !profile?.username) return;
    try {
      const docRef = doc(db, 'artifacts', appId, 'public', 'data', 'profiles', profile.username);
      await setDoc(docRef, { adWatchIngredients: nextList }, { merge: true });
      setProfile((prev) => (prev ? { ...prev, adWatchIngredients: nextList } : prev));
    } catch (e) {}
  };

  const toggleWatchItem = (item) => {
    const next = watchlist.includes(item)
      ? watchlist.filter((x) => x !== item)
      : [...watchlist, item];
    saveWatchlist(next);
  };

  const addCustomWatchItem = (e) => {
    e.preventDefault();
    const clean = customWatchInput.trim();
    if (!clean) return;
    if (!watchlist.includes(clean)) saveWatchlist([...watchlist, clean]);
    setCustomWatchInput('');
  };

  const analyzeMenuInput = async (base64Data, textDish) => {
    setIsAnalyzingMenu(true);
    setMenuResult(null);

    const knownAllergens = [
      ...(profile?.foodAllergy || []),
      ...(profile?.airAllergy || []),
      ...(profile?.cosmeticAllergy || [])
    ].filter((x) => x && x !== 'none').map((k) => (t(k) !== k ? t(k) : k));
    const customAllergens = [
      profile?.customFoodAllergy, profile?.customFood,
      profile?.customAirAllergy, profile?.customAir,
      profile?.customCosmeticAllergy, profile?.customCosmetic,
      profile?.suspectedAllergy
    ].filter((v) => v && v.trim());

    const prompt = `You are a concise family dining helper for "異起舒膚｜DermaCare".
Known allergens: ${[...knownAllergens, ...customAllergens].join(', ') || 'None'}.
Parent watchlist ingredients: ${watchlist.join(', ') || 'None'}.
Task: ${base64Data ? 'Identify the dishes/ingredients in this menu or meal photo and flag any matched allergens or watchlist items.' : `Identify likely ingredients in "${textDish}" and flag any matched allergens or watchlist items.`}
Do NOT diagnose medical allergies. Output strictly in language: ${lang}.
Return ONLY valid JSON:
{
  "dish_name": "Short dish or menu name",
  "matched_allergens": ["Matched known allergen if any"],
  "matched_watchlist": ["Matched watchlist item if any"],
  "risk_level": "safe | caution | warning",
  "summary": "Brief, easy-to-read summary for parents (2-4 short lines)."
}`;

    try {
      const resText = base64Data
        ? await callGeminiImage(prompt, base64Data.split(',')[1])
        : await callGemini(prompt, 'Return valid JSON only.');
      setMenuResult(JSON.parse(cleanJSON(resText)));
      addExp(5);
    } catch (e) {
      showToast(e.message || (isZh ? '菜單辨識失敗，請重試' : 'Menu scan failed'), 'error');
    }
    setIsAnalyzingMenu(false);
  };

  const applyMenuResultToForm = () => {
    if (!menuResult) return;
    const dishText = menuResult.dish_name || manualDishInput;
    const flags = Array.from(new Set([
      ...(menuResult.matched_allergens || []),
      ...(menuResult.matched_watchlist || [])
    ]));
    if (dishText) setDiet((prev) => (prev ? `${prev}、${dishText}` : dishText));
    if (!place.trim()) setPlace(isZh ? '餐廳' : 'Dining');
    if (flags.length > 0) setMatchedFlags((prev) => Array.from(new Set([...prev, ...flags])));
    setShowMenuModal(false);
    showToast(isZh ? '已帶入飲食內容，按「儲存這筆足跡」即可完成！' : 'Filled into diet field!');
  };

  const resetForm = () => {
    setPlace('');
    setDiet('');
    setHasFlare(false);
    setItchLevel(5);
    setMatchedFlags([]);
    setShowMoreOptions(false);
    setOccurredAt(formatLocalDateTime());
    setNote('');
    setEditingId(null);
  };

  const handleSaveRecord = async (e) => {
    e.preventDefault();
    if (!place.trim() && !diet.trim()) {
      showToast(isZh ? '請至少填寫「去了哪裡」或「吃了什麼」喔！' : 'Please enter a place or meal first!', 'error');
      return;
    }
    setIsSaving(true);
    try {
      const ts = showMoreOptions && occurredAt ? new Date(occurredAt).getTime() : editingId ? new Date(occurredAt).getTime() : Date.now();
      const payload = {
        username: appUser,
        timestamp: Number.isNaN(ts) ? Date.now() : ts,
        place: place.trim() || (isZh ? '未填寫地點' : 'Unspecified'),
        activities: [],
        diet: diet.trim(),
        env: {
          temp: envData.temp,
          humidity: envData.humidity,
          aqi: envData.aqi
        },
        coords: coords || null,
        hasFlare: Boolean(hasFlare),
        itchLevel: hasFlare ? Number(itchLevel) : 0,
        matchedFlags,
        note: note.trim()
      };

      if (editingId) {
        await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'ad_footprints', editingId), payload);
        setRecords((prev) => prev.map((r) => (r.id === editingId ? { id: editingId, ...payload } : r)).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)));
        showToast(isZh ? '足跡紀錄已更新！' : 'Footprint updated!');
      } else {
        const docRef = await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'ad_footprints'), payload);
        setRecords((prev) => [{ id: docRef.id, ...payload }, ...prev].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)));
        addExp(5);
        showToast(isZh ? '✨ 記錄完成！' : '✨ Saved!');
      }
      resetForm();
    } catch (err) {
      showToast(isZh ? '儲存失敗，請重試' : 'Failed to save', 'error');
    }
    setIsSaving(false);
  };

  const handleEditRecord = (rec) => {
    setEditingId(rec.id);
    setPlace(rec.place === '未填寫地點' ? '' : rec.place || '');
    setDiet(rec.diet || '');
    setHasFlare(Boolean(rec.hasFlare));
    setItchLevel(rec.itchLevel || 5);
    setMatchedFlags(Array.isArray(rec.matchedFlags) ? rec.matchedFlags : []);
    setOccurredAt(formatLocalDateTime(rec.timestamp || Date.now()));
    setNote(rec.note || '');
    setShowMoreOptions(Boolean(rec.note));
    setSubTab('log');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const confirmDeleteRecord = async () => {
    if (!deleteTarget?.id) return;
    setIsDeleting(true);
    try {
      await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'ad_footprints', deleteTarget.id));
      setRecords((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      if (editingId === deleteTarget.id) resetForm();
      setDeleteTarget(null);
      showToast(isZh ? '已刪除此筆紀錄' : 'Record deleted');
    } catch (err) {
      showToast(isZh ? '刪除失敗，請重試' : 'Delete failed', 'error');
    }
    setIsDeleting(false);
  };

  // 與手動發作標記 OR 模組 2 發作快照（前 24 小時）自動交叉比對
  const isFlareLinked = (rec) => {
    if (rec.hasFlare) return true;
    const recTs = rec.timestamp || 0;
    return adFlares.some((fl) => {
      const diff = (fl.timestamp || 0) - recTs;
      return diff >= 0 && diff <= 24 * 60 * 60 * 1000;
    });
  };

  const flareLinkedRecords = records.filter(isFlareLinked);
  const hasEnoughClueData = flareLinkedRecords.length >= 3;

  const clueChartData = (() => {
    if (!hasEnoughClueData) return [];
    const counts = {};
    const bump = (label, category) => {
      const key = `${category}:${label}`;
      if (!counts[key]) counts[key] = { name: label, category, count: 0 };
      counts[key].count += 1;
    };
    flareLinkedRecords.forEach((rec) => {
      if (rec.place && rec.place !== '未填寫地點' && rec.place !== 'Unspecified') {
        bump(rec.place, isZh ? '場所' : 'Place');
      }
      if (rec.diet) {
        rec.diet
          .split(/[,，、+\n]+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .forEach((food) => bump(food, isZh ? '飲食' : 'Food'));
      }
      (rec.matchedFlags || []).forEach((flag) => bump(flag, isZh ? '關注成分' : 'Watchlist'));
      if (rec.env?.temp !== null && rec.env?.temp !== undefined && rec.env.temp >= 28) {
        bump(isZh ? '氣溫悶熱' : 'Hot', isZh ? '環境' : 'Env');
      }
      if (rec.env?.humidity !== null && rec.env?.humidity !== undefined) {
        if (rec.env.humidity >= 70) bump(isZh ? '環境潮濕' : 'Humid', isZh ? '環境' : 'Env');
        else if (rec.env.humidity < 45) bump(isZh ? '環境乾燥' : 'Dry', isZh ? '環境' : 'Env');
      }
      if (rec.env?.aqi !== null && rec.env?.aqi !== undefined && rec.env.aqi >= 50) {
        bump(isZh ? '空品偏弱' : 'Poor AQI', isZh ? '環境' : 'Env');
      }
    });
    return Object.values(counts)
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  })();

  const runAIClueAnalysis = async () => {
    if (!hasEnoughClueData) return;
    setIsAnalyzingClues(true);
    setAiClueReport('');

    const serialized = flareLinkedRecords.slice(0, 20).map((r) => ({
      time: new Date(r.timestamp).toLocaleString('zh-TW'),
      place: r.place,
      diet: r.diet,
      matchedFlags: r.matchedFlags,
      env: r.env,
      itchLevel: r.itchLevel
    }));

    const prompt = `You are a concise, supportive Atopic Dermatitis log assistant for "異起舒膚｜DermaCare".
Flare-linked footprints (${flareLinkedRecords.length} entries):
${JSON.stringify(serialized)}
Known profile allergens: ${JSON.stringify({ food: profile?.foodAllergy, air: profile?.airAllergy, watchlist })}.

RULES:
1. NEVER diagnose a true allergen or medical cause.
2. Briefly summarize recurring places, foods, and weather patterns that showed up repeatedly before flares.
3. Recommend sharing these clues with a dermatologist.
4. Reply strictly in ${lang}, clear and easy for parents to read.`;

    try {
      const reply = await callGemini(prompt);
      setAiClueReport(reply);
      addExp(10);
    } catch (e) {
      showToast(e.message || (isZh ? '線索整理失敗，請重試' : 'Analysis failed'), 'error');
    }
    setIsAnalyzingClues(false);
  };

  const filteredRecords = records.filter((rec) => (filterMode === 'flare' ? isFlareLinked(rec) : true));

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 space-y-5 relative">
      {/* 刪除確認彈窗 */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-sm p-6 shadow-2xl border border-rose-100 text-center animate-[fadeIn_0.2s_ease-out]">
            <h3 className="text-lg font-extrabold text-slate-900">{isZh ? '確認刪除此筆足跡？' : 'Delete this record?'}</h3>
            <div className="mt-3 p-3 bg-slate-50 rounded-2xl text-xs text-slate-700 font-bold truncate">
              📍 {deleteTarget.place}{deleteTarget.diet ? ` · 🍽️ ${deleteTarget.diet}` : ''}
            </div>
            <div className="flex gap-3 mt-5">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={confirmDeleteRecord}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl shadow-sm transition"
              >
                {isDeleting ? '...' : (isZh ? '刪除' : 'Delete')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 外食菜單相機全螢幕 */}
      {cameraOpen && (
        <div className="fixed inset-0 z-[60] bg-black flex flex-col animate-[fadeIn_0.2s_ease-out]">
          <div className="flex justify-between items-center p-4 bg-gradient-to-b from-black/80 to-transparent absolute top-0 w-full z-10">
            <button onClick={stopCamera} className="text-white bg-gray-800/80 p-2 rounded-full">
              <ChevronLeft size={24} />
            </button>
            <span className="text-white font-bold">{isZh ? '拍攝外食菜單' : 'Scan Menu'}</span>
            <div className="w-10"></div>
          </div>
          <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover"></video>
          <canvas ref={canvasRef} className="hidden"></canvas>
          <div className="absolute bottom-0 w-full p-8 flex justify-center bg-gradient-to-t from-black/80 to-transparent">
            <button onClick={captureMenuPhoto} className="w-20 h-20 bg-white rounded-full border-4 border-gray-300 shadow-2xl active:scale-95 transition flex items-center justify-center">
              <Camera size={32} className="text-gray-800" />
            </button>
          </div>
        </div>
      )}

      {/* 外食菜單拍照比對彈窗（乾淨獨立，用完即關） */}
      {showMenuModal && (
        <div className="fixed inset-0 bg-slate-900/55 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white rounded-3xl w-full max-w-md max-h-[88vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden animate-[fadeIn_0.2s_ease-out]">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Utensils size={19} />
                </div>
                <h3 className="font-extrabold text-base sm:text-lg text-slate-900">
                  {isZh ? '外食菜單拍照比對' : 'Dining Menu Scan'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowMenuModal(false)}
                className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <input
                type="file"
                accept="image/*"
                ref={menuFileInputRef}
                onChange={handleMenuFileChange}
                className="hidden"
              />

              {/* 拍照 / 上傳 兩大按鈕 */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={openMenuCamera}
                  className="flex flex-col items-center justify-center p-4 bg-blue-50/70 hover:bg-blue-100/70 rounded-2xl border border-blue-200 transition active:scale-95"
                >
                  <Camera size={28} className="text-blue-600 mb-1.5" />
                  <span className="font-bold text-slate-800 text-sm">{isZh ? '拍照辨識' : 'Take Photo'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => menuFileInputRef.current?.click()}
                  className="flex flex-col items-center justify-center p-4 bg-indigo-50/70 hover:bg-indigo-100/70 rounded-2xl border border-indigo-200 transition active:scale-95"
                >
                  <Upload size={28} className="text-indigo-600 mb-1.5" />
                  <span className="font-bold text-slate-800 text-sm">{isZh ? '選取照片' : 'Upload'}</span>
                </button>
              </div>

              {/* 快速輸入菜名 */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!manualDishInput.trim()) return;
                  setMenuImageSrc(null);
                  analyzeMenuInput(null, manualDishInput.trim());
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={manualDishInput}
                  onChange={(e) => setManualDishInput(e.target.value)}
                  placeholder={isZh ? '或輸入菜名（如：海鮮粥、花生吐司）' : 'Or type dish name'}
                  className="flex-1 bg-slate-50 border border-slate-200 px-3 py-2.5 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-400"
                />
                <button
                  type="submit"
                  disabled={isAnalyzingMenu}
                  className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-sm shrink-0 disabled:opacity-50"
                >
                  {isZh ? '比對' : 'Check'}
                </button>
              </form>

              {/* 可收合的家長關注成分設定（平常不佔空間） */}
              <div className="rounded-2xl bg-slate-50/80 border border-slate-200/80 p-3">
                <button
                  type="button"
                  onClick={() => setShowWatchEditor((v) => !v)}
                  className="w-full flex items-center justify-between text-xs font-extrabold text-slate-600"
                >
                  <span>🛡️ {isZh ? `家長關注成分（已選 ${watchlist.length} 項）` : `Parent Watchlist (${watchlist.length})`}</span>
                  <span className="text-blue-600">{showWatchEditor ? (isZh ? '收合' : 'Hide') : (isZh ? '調整' : 'Edit')}</span>
                </button>
                {showWatchEditor && (
                  <div className="mt-3 pt-3 border-t border-slate-200/80 space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {Array.from(new Set([...DEFAULT_WATCHLIST, ...watchlist])).map((wItem) => {
                        const selected = watchlist.includes(wItem);
                        return (
                          <button
                            key={wItem}
                            type="button"
                            onClick={() => toggleWatchItem(wItem)}
                            className={`text-xs font-bold px-2.5 py-1 rounded-full border transition ${
                              selected
                                ? 'bg-amber-500 text-white border-amber-500'
                                : 'bg-white text-slate-600 border-slate-200'
                            }`}
                          >
                            {selected ? '✓ ' : '+ '}{wItem}
                          </button>
                        );
                      })}
                    </div>
                    <form onSubmit={addCustomWatchItem} className="flex gap-1.5">
                      <input
                        type="text"
                        value={customWatchInput}
                        onChange={(e) => setCustomWatchInput(e.target.value)}
                        placeholder={isZh ? '新增關注成分...' : 'Add custom item...'}
                        className="flex-1 bg-white border border-slate-200 px-2.5 py-1.5 rounded-lg text-xs outline-none"
                      />
                      <button type="submit" className="px-3 py-1.5 bg-amber-500 text-white text-xs font-bold rounded-lg">
                        +
                      </button>
                    </form>
                  </div>
                )}
              </div>

              {menuImageSrc && (
                <img src={menuImageSrc} alt="Menu" className="w-full h-40 object-cover rounded-2xl border border-slate-200" />
              )}

              {isAnalyzingMenu && (
                <div className="py-6 flex flex-col items-center">
                  <div className="w-8 h-8 border-4 border-blue-100 border-t-blue-600 rounded-full animate-spin mb-2"></div>
                  <span className="text-xs font-bold text-slate-500">{isZh ? '正在比對菜單成分...' : 'Checking ingredients...'}</span>
                </div>
              )}

              {menuResult && !isAnalyzingMenu && (
                <div className="rounded-2xl border border-slate-200 overflow-hidden">
                  <div
                    className={`px-4 py-3 text-white font-extrabold text-sm flex items-center gap-2 ${
                      menuResult.risk_level === 'safe'
                        ? 'bg-emerald-500'
                        : menuResult.risk_level === 'caution'
                        ? 'bg-amber-500'
                        : 'bg-rose-500'
                    }`}
                  >
                    {menuResult.risk_level === 'safe' ? <CheckCircle size={18} /> : <AlertTriangle size={18} />}
                    <span>{menuResult.dish_name || (isZh ? '菜單比對結果' : 'Result')}</span>
                  </div>
                  <div className="p-4 bg-slate-50/70 space-y-3">
                    {((menuResult.matched_allergens || []).length > 0 || (menuResult.matched_watchlist || []).length > 0) && (
                      <div className="flex flex-wrap gap-1.5">
                        {(menuResult.matched_allergens || []).map((a, i) => (
                          <span key={`a-${i}`} className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 border border-rose-200">
                            🚨 {a}
                          </span>
                        ))}
                        {(menuResult.matched_watchlist || []).map((w, i) => (
                          <span key={`w-${i}`} className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                            ⚠️ {w}
                          </span>
                        ))}
                      </div>
                    )}
                    <p className="text-xs sm:text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                      {menuResult.summary}
                    </p>
                    <button
                      type="button"
                      onClick={applyMenuResultToForm}
                      className="w-full py-3 bg-teal-600 hover:bg-teal-700 text-white font-extrabold rounded-xl text-sm shadow-sm transition"
                    >
                      ✓ {isZh ? '帶入「吃了什麼」' : 'Fill into Diet Field'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 頁首標題卡（極簡） */}
      <div className="bg-white rounded-3xl p-4 shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            stopCamera();
            setActiveTab('atopic');
            setView('dashboard');
          }}
          className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition shrink-0"
        >
          <ChevronLeft size={22} />
        </button>
        <div className="w-10 h-10 rounded-2xl bg-teal-50 text-teal-600 ring-1 ring-teal-100 flex items-center justify-center shrink-0">
          <Navigation size={21} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-extrabold text-slate-900 leading-tight truncate">{ui.title}</h2>
          {/* 一行靜默環境狀態條（自動帶入，免手動輸入） */}
          <div className="flex items-center gap-2 mt-0.5 text-[11px] font-bold text-slate-500">
            {envData.temp !== null ? (
              <span>🌡️ {envData.temp}°C · 💧 {envData.humidity}% · 🍃 AQI {envData.aqi}</span>
            ) : (
              <span>{fetchingEnv ? (isZh ? '自動定位氣象中...' : 'Locating weather...') : (isZh ? '自動記錄環境中' : 'Auto weather')}</span>
            )}
            <button
              type="button"
              onClick={() => refreshAmbientEnv(true, true)}
              disabled={fetchingEnv}
              className="text-teal-600 hover:underline disabled:opacity-40"
            >
              {isZh ? '更新定位' : 'Refresh'}
            </button>
          </div>
        </div>
      </div>

      {/* 兩格極簡切換：快速記錄 / 誘因線索 */}
      <div className="grid grid-cols-2 gap-1.5 bg-slate-200/70 p-1.5 rounded-2xl">
        <button
          type="button"
          onClick={() => setSubTab('log')}
          className={`py-2.5 rounded-xl text-sm font-extrabold flex items-center justify-center gap-1.5 transition ${
            subTab === 'log' ? 'bg-white text-teal-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <MapPin size={16} />
          <span>{ui.tabLog}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('clues')}
          className={`py-2.5 rounded-xl text-sm font-extrabold flex items-center justify-center gap-1.5 transition ${
            subTab === 'clues' ? 'bg-white text-violet-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Sparkles size={16} />
          <span>{ui.tabClues}</span>
        </button>
      </div>

      {/* ================= 分頁 1：極簡快速記錄＋時間軸 ================= */}
      {subTab === 'log' && (
        <div className="space-y-5 animate-[fadeIn_0.25s_ease-out]">
          {/* 超精簡 3 步記錄卡 */}
          <form onSubmit={handleSaveRecord} className="bg-white p-5 sm:p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-4">
            {editingId && (
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-teal-50 text-teal-800 text-xs font-extrabold">
                <span>✏️ {isZh ? '正在編輯足跡紀錄' : 'Editing record'}</span>
                <button type="button" onClick={resetForm} className="underline">{t('cancel')}</button>
              </div>
            )}

            {/* 1. 去了哪裡 */}
            <div className="space-y-2">
              <label className="block text-sm font-extrabold text-slate-800">📍 {ui.placeLabel}</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={place}
                  onChange={(e) => setPlace(e.target.value)}
                  placeholder={ui.placePh}
                  className="flex-1 bg-slate-50/80 focus:bg-white border border-slate-200 p-3 rounded-xl text-sm outline-none focus:ring-2 focus:ring-teal-400"
                />
                <MicButton onResult={(txt) => setPlace((p) => (p ? `${p} ${txt}` : txt))} />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PLACES.map((qp) => {
                  const cleanVal = qp.replace(/^[^\s]+\s/, '');
                  const active = place === cleanVal;
                  return (
                    <button
                      key={qp}
                      type="button"
                      onClick={() => setPlace(cleanVal)}
                      className={`text-xs font-bold px-3 py-1.5 rounded-full border transition ${
                        active
                          ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-teal-50'
                      }`}
                    >
                      {qp}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. 吃了什麼（內建一鍵「拍菜單」按鈕） */}
            <div className="space-y-2">
              <label className="block text-sm font-extrabold text-slate-800">🍽️ {ui.dietLabel}</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={diet}
                  onChange={(e) => setDiet(e.target.value)}
                  placeholder={ui.dietPh}
                  className="flex-1 bg-slate-50/80 focus:bg-white border border-slate-200 p-3 rounded-xl text-sm outline-none focus:ring-2 focus:ring-teal-400"
                />
                <button
                  type="button"
                  onClick={() => {
                    setMenuResult(null);
                    setMenuImageSrc(null);
                    setShowMenuModal(true);
                  }}
                  className="px-3.5 py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl font-extrabold text-xs sm:text-sm flex items-center gap-1.5 shrink-0 transition active:scale-95"
                >
                  <Camera size={16} />
                  <span>{ui.scanMenuBtn}</span>
                </button>
              </div>
              {matchedFlags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {matchedFlags.map((fl, i) => (
                    <span key={i} className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1">
                      ⚠️ {fl}
                      <button type="button" onClick={() => setMatchedFlags((prev) => prev.filter((_, idx) => idx !== i))}>×</button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* 3. 皮膚狀態二選一 */}
            <div className="space-y-2.5">
              <label className="block text-sm font-extrabold text-slate-800">🩹 {ui.statusLabel}</label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setHasFlare(false)}
                  className={`py-2.5 rounded-xl font-bold text-sm border transition ${
                    !hasFlare
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                      : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  🟢 {ui.statusOk}
                </button>
                <button
                  type="button"
                  onClick={() => setHasFlare(true)}
                  className={`py-2.5 rounded-xl font-bold text-sm border transition ${
                    hasFlare
                      ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                      : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  🟠 {ui.statusFlare}
                </button>
              </div>

              {hasFlare && (
                <div className="p-3.5 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-1.5 animate-[fadeIn_0.2s_ease-out]">
                  <div className="flex justify-between text-xs font-extrabold text-rose-700">
                    <span>{isZh ? '當下癢感程度 (0–10)' : 'Itch Level (0–10)'}</span>
                    <span className="text-base">{itchLevel}</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="10"
                    value={itchLevel}
                    onChange={(e) => setItchLevel(Number(e.target.value))}
                    className="w-full accent-rose-600"
                  />
                </div>
              )}
            </div>

            {/* 選填折疊：時間與備註（平常隱藏保持畫面清爽） */}
            <div>
              <button
                type="button"
                onClick={() => setShowMoreOptions((v) => !v)}
                className="text-xs font-bold text-slate-500 hover:text-teal-600 transition"
              >
                {showMoreOptions ? '▾ ' : '▸ '}{ui.moreToggle}
              </button>
              {showMoreOptions && (
                <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/70">
                  <input
                    type="datetime-local"
                    value={occurredAt}
                    onChange={(e) => setOccurredAt(e.target.value)}
                    className="w-full bg-white border border-slate-200 px-3 py-2 rounded-xl text-xs outline-none focus:ring-2 focus:ring-teal-400"
                  />
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={isZh ? '備註（例如：流很多汗、運動後）' : 'Optional note...'}
                    className="w-full bg-white border border-slate-200 px-3 py-2 rounded-xl text-xs outline-none focus:ring-2 focus:ring-teal-400"
                  />
                </div>
              )}
            </div>

            {/* 儲存主按鈕 */}
            <button
              type="submit"
              disabled={isSaving}
              className={`w-full py-3.5 ${tColor.bg} ${tColor.hover} text-white font-extrabold rounded-2xl shadow-md transition active:scale-[0.98] disabled:opacity-50`}
            >
              {isSaving ? '...' : editingId ? ui.updateBtn : ui.saveBtn}
            </button>
          </form>

          {/* 精簡時間軸列表 */}
          <div className="bg-white p-5 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-3.5">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
              <h3 className="font-extrabold text-base sm:text-lg text-slate-900 flex items-center gap-1.5">
                <Clock size={18} className="text-teal-600" />
                {ui.timelineTitle}
                <span className="text-xs font-bold bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">
                  {records.length}
                </span>
              </h3>
              <div className="flex gap-1 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setFilterMode('all')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                    filterMode === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                  }`}
                >
                  {ui.filterAll}
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode('flare')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                    filterMode === 'flare' ? 'bg-rose-500 text-white shadow-sm' : 'text-slate-500'
                  }`}
                >
                  {ui.filterFlare} ({flareLinkedRecords.length})
                </button>
              </div>
            </div>

            {loadingRecs ? (
              <div className="py-8 text-center text-sm font-bold text-slate-400 animate-pulse">Loading...</div>
            ) : filteredRecords.length === 0 ? (
              <div className="py-8 px-4 text-center text-sm font-semibold text-slate-400 bg-slate-50/70 rounded-2xl border border-dashed border-slate-200">
                {ui.emptyList}
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                {filteredRecords.map((rec) => {
                  const linked = isFlareLinked(rec);
                  return (
                    <div
                      key={rec.id}
                      className={`p-3.5 rounded-2xl border flex items-start justify-between gap-3 ${
                        linked ? 'bg-rose-50/50 border-rose-200/80' : 'bg-slate-50/80 border-slate-100'
                      }`}
                    >
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-slate-400">
                            {new Date(rec.timestamp).toLocaleString(isZh ? 'zh-TW' : 'en-US', {
                              month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
                            })}
                          </span>
                          {linked && (
                            <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                              🟠 {isZh ? '伴隨發作' : 'Flare'}{rec.itchLevel > 0 ? ` ${rec.itchLevel}/10` : ''}
                            </span>
                          )}
                          {rec.env?.temp !== null && rec.env?.temp !== undefined && (
                            <span className="text-[11px] font-semibold text-slate-500">
                              🌡️{rec.env.temp}°C · 💧{rec.env.humidity}%
                            </span>
                          )}
                        </div>
                        <div className="font-extrabold text-sm sm:text-base text-slate-900 break-words">
                          📍 {rec.place}
                          {rec.diet && <span className="font-semibold text-slate-700">　🍽️ {rec.diet}</span>}
                        </div>
                        {(rec.matchedFlags || []).length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {rec.matchedFlags.map((fl, idx) => (
                              <span key={idx} className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                                ⚠️ {fl}
                              </span>
                            ))}
                          </div>
                        )}
                        {rec.note && <p className="text-xs text-slate-500">📝 {rec.note}</p>}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleEditRecord(rec)}
                          className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-400 hover:text-teal-600 transition"
                          title={isZh ? '編輯' : 'Edit'}
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(rec)}
                          className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-400 hover:text-rose-600 transition"
                          title={isZh ? '刪除' : 'Delete'}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= 分頁 2：發作交叉比對與誘因線索 ================= */}
      {subTab === 'clues' && (
        <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-5 animate-[fadeIn_0.25s_ease-out]">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <Sparkles size={19} className="text-violet-600" />
              {isZh ? '反覆出現的可能誘因線索' : 'Recurring Trigger Clues'}
            </h3>
            <span className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
              {isZh ? `發作關聯 ${flareLinkedRecords.length} 筆` : `${flareLinkedRecords.length} flare-linked`}
            </span>
          </div>

          {!hasEnoughClueData ? (
            <div className="p-6 rounded-2xl bg-amber-50/70 border border-amber-200 text-center space-y-3">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 font-black text-base">
                ⏳ {ui.insufficientTitle}
              </div>
              <p className="text-xs sm:text-sm text-amber-900/90 max-w-md mx-auto leading-relaxed">
                {ui.insufficientDesc}
              </p>
              <div className="text-xs font-extrabold text-amber-700">
                {isZh ? `進度：${flareLinkedRecords.length} / 3 筆` : `Progress: ${flareLinkedRecords.length} / 3`}
              </div>
              <button
                type="button"
                onClick={() => setSubTab('log')}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm shadow-sm transition"
              >
                {isZh ? '回去快速記一筆' : 'Log a Footprint'}
              </button>
            </div>
          ) : (
            <>
              {clueChartData.length > 0 && (
                <div className="space-y-3">
                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={clueChartData} margin={{ top: 8, right: 10, left: -20, bottom: 4 }}>
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgb(0 0 0 / 0.1)' }} />
                        <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                          {clueChartData.map((entry, idx) => (
                            <Cell key={idx} fill={['#0d9488', '#7c3aed', '#f59e0b', '#e11d48', '#2563eb', '#10b981'][idx % 6]} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {clueChartData.map((c, idx) => (
                      <span key={idx} className="text-xs font-bold px-3 py-1 rounded-full bg-slate-50 text-slate-700 border border-slate-200">
                        [{c.category}] {c.name} × {c.count}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={isAnalyzingClues}
                onClick={runAIClueAnalysis}
                className="w-full py-3.5 bg-violet-600 hover:bg-violet-700 text-white font-extrabold rounded-2xl shadow-md transition disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <Sparkles size={18} />
                <span>{isAnalyzingClues ? ui.aiClueLoading : ui.aiClueBtn}</span>
              </button>

              {aiClueReport && (
                <div className="p-4 sm:p-5 rounded-2xl bg-indigo-50/50 border border-indigo-100 space-y-3 animate-[fadeIn_0.25s_ease-out]">
                  <div className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                    {aiClueReport}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSendToLine(`🧭 異起舒膚｜DermaCare 行程足跡誘因線索：\n\n${aiClueReport}`)}
                    className="w-full py-2.5 bg-[#06C755] hover:bg-[#05b34c] text-white font-bold rounded-xl text-sm flex items-center justify-center gap-1.5 transition"
                  >
                    <Share2 size={16} /> {t('send_line')}
                  </button>
                </div>
              )}
            </>
          )}

          <div className="p-3 rounded-2xl bg-slate-50/80 border border-slate-200/80 text-xs text-slate-500 leading-relaxed flex items-start gap-2">
            <AlertCircle size={15} className="text-slate-400 shrink-0 mt-0.5" />
            <span>{ui.disclaimer}</span>
          </div>
        </div>
      )}
    </div>
  );
};

/* 📸 異位性皮膚炎專屬模組 2：發作快照與症狀日誌（多圖保存、癢痛評分、24h行程關聯、前後對比） */
const ADF2FlareSnapshotView = () => {
  const {
    baseUser, appUser, db, appId, profile, lang, t, tColor,
    setView, setActiveTab, showToast, addExp, handleSendToLine
  } = useAppContext();

  const isZh = lang.startsWith('zh');
  const formatLocalDateTime = (ms = Date.now()) => {
    const d = new Date(ms);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const DURATION_PRESETS = isZh
    ? ['約 30 分鐘', '約 1 小時', '約 3 小時', '約半天', '整天／持續中']
    : ['~30 min', '~1 hour', '~3 hours', '~Half day', 'All day / Ongoing'];

  const BODY_PART_PRESETS = isZh
    ? ['左手肘內側', '右手肘內側', '左膝窩', '右膝窩', '臉頰／下巴', '頸部／耳後', '手腕／手背', '腳踝／足背', '軀幹／背部']
    : ['Left Inner Elbow', 'Right Inner Elbow', 'Left Behind Knee', 'Right Behind Knee', 'Cheeks / Chin', 'Neck / Behind Ears', 'Wrists / Hands', 'Ankles / Feet', 'Torso / Back'];

  const SKIN_CHANGE_PRESETS = isZh
    ? ['紅斑泛紅', '乾燥脫屑', '抓痕破皮', '水泡滲液', '結痂', '皮膚增厚／粗糙', '腫脹發熱']
    : ['Redness / Erythema', 'Dryness / Flaking', 'Scratch Marks', 'Oozing / Blisters', 'Crusting', 'Thickened Skin', 'Swelling / Warmth'];

  const ui = {
    title: t('ad_m2_title'),
    tabNew: isZh ? '新增發作快照' : 'New Snapshot',
    tabHistory: isZh ? '發作日誌與相簿' : 'History & Album',
    tabCompare: isZh ? '前後照片對比' : 'Before & After',
    photoTitle: isZh ? '發作照片（最多 4 張，依日期保存）' : 'Flare Photos (Up to 4, Saved by Date)',
    takePhoto: isZh ? '立即拍照' : 'Take Photo',
    uploadPhoto: isZh ? '上傳照片' : 'Upload Photos',
    statusTitle: isZh ? '發作當下狀況' : 'Flare Status',
    flareTime: isZh ? '發作時間' : 'Onset Time',
    durationLabel: isZh ? '持續時間' : 'Duration',
    durationPh: isZh ? '例如：約 3 小時' : 'e.g. ~3 hours',
    bodyPartLabel: isZh ? '發作部位（可複選或自行輸入）*' : 'Affected Areas (Multi-select or custom)*',
    bodyPartCustomPh: isZh ? '其他部位（例如：眼皮、手指關節）' : 'Other area (e.g. eyelids, knuckles)',
    itchLabel: isZh ? '癢感評分 (0–10)' : 'Itch Score (0–10)',
    painLabel: isZh ? '痛感評分 (0–10)' : 'Pain Score (0–10)',
    skinChangeLabel: isZh ? '當下皮膚變化（可複選）' : 'Visible Skin Changes',
    envLabel: isZh ? '當下環境資訊（選填，可自動抓取）' : 'Ambient Environment (Optional)',
    fetchEnvBtn: isZh ? '定位抓取溫濕度' : 'Auto-Fetch Weather',
    fetchingEnv: isZh ? '讀取中...' : 'Fetching...',
    noteLabel: isZh ? '發作過程與感受備註' : 'Additional Notes',
    notePh: isZh ? '例如：半夜癢醒抓到破皮、洗完澡特別刺痛...' : 'e.g. Woke up itching at night, stinging after shower...',
    saveBtn: isZh ? '儲存這筆發作快照' : 'Save Flare Snapshot',
    updateBtn: isZh ? '更新這筆發作快照' : 'Update Flare Snapshot',
    redFlagTitle: isZh ? '紅旗警訊提醒：留意傷口感染風險' : 'Red Flag Notice: Watch for Signs of Infection',
    redFlagDesc: isZh
      ? '您勾選了「水泡滲液／腫脹發熱」或痛感偏高，搔抓後的開放性傷口可能增加細菌感染或蜂窩性組織炎風險。若合併持續滲膿、紅腫擴大或發燒，請儘速就醫由皮膚科醫師評估。'
      : 'You noted oozing/swelling or high pain. Scratched skin can increase bacterial infection risk. If you notice pus, spreading redness, or fever, please seek medical care promptly.',
    emptyHistory: isZh ? '尚無發作快照紀錄，請從上方「新增發作快照」留下第一筆發作當下的照片與症狀紀錄！' : 'No flare snapshots yet. Create your first snapshot in the first tab!',
    searchPh: isZh ? '搜尋部位、皮膚變化或備註...' : 'Search body area, skin changes, or notes...',
    compareHint: isZh ? '選擇兩筆不同時間的發作快照，即可並排檢視照片前後差異與癢痛指數變化。' : 'Select two flare snapshots to compare photos and itch/pain changes side by side.',
    compareNeedTwo: isZh ? '需要至少 2 筆發作快照才能進行前後日期對比，請先再記錄一筆發作快照！' : 'At least 2 flare snapshots are needed for before-and-after comparison.',
    beforeLabel: isZh ? '前期快照（較早）' : 'Earlier Snapshot (Before)',
    afterLabel: isZh ? '近期快照（較晚）' : 'Later Snapshot (After)',
    aiCompareBtn: isZh ? 'AI 整理兩次紀錄的客觀差異（供回診口述）' : 'AI Summarize Differences for Doctor Visit',
    aiCompareLoading: isZh ? '正在整理兩次快照的症狀與照片差異...' : 'Summarizing symptom & photo changes...',
    disclaimer: isZh
      ? '醫療界線聲明：發作照片與症狀評分僅供居家病程追蹤與醫師回診參考，AI 整理結果不構成醫療診斷，亦不取代專業醫師評估。'
      : 'Medical Boundary Notice: Flare photos and symptom scores are for home tracking and clinical consultation reference only, and do not replace professional medical diagnosis.',
    delTitle: isZh ? '確認刪除此筆發作快照？' : 'Delete this flare snapshot?',
    delDesc: isZh ? '刪除後照片與症狀紀錄將無法復原。' : 'Deleted photos and symptom data cannot be recovered.'
  };

  const [subTab, setSubTab] = useState('new'); // 'new' | 'history' | 'compare'
  const [flares, setFlares] = useState([]);
  const [footprints, setFootprints] = useState([]);
  const [loadingData, setLoadingData] = useState(false);

  // 表單狀態
  const [editingId, setEditingId] = useState(null);
  const [occurredAt, setOccurredAt] = useState(() => formatLocalDateTime());
  const [durationText, setDurationText] = useState(isZh ? '約 1 小時' : '~1 hour');
  const [bodyParts, setBodyParts] = useState([]);
  const [customBodyPart, setCustomBodyPart] = useState('');
  const [itchLevel, setItchLevel] = useState(6);
  const [painLevel, setPainLevel] = useState(3);
  const [skinChanges, setSkinChanges] = useState([]);
  const [photos, setPhotos] = useState([]); // Array of compressed JPEG dataURLs (max 4)
  const [envTemp, setEnvTemp] = useState('');
  const [envHumid, setEnvHumid] = useState('');
  const [envAqi, setEnvAqi] = useState('');
  const [fetchingEnv, setFetchingEnv] = useState(false);
  const [note, setNote] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // 相機與預覽燈箱
  const [cameraOpen, setCameraOpen] = useState(false);
  const [streamTick, setStreamTick] = useState(0);
  const [lightboxPhoto, setLightboxPhoto] = useState(null);
  const fileInputRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  // 歷史篩選、刪除與對比狀態
  const [searchTerm, setSearchTerm] = useState('');
  const [partFilter, setPartFilter] = useState('all');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [compareBeforeId, setCompareBeforeId] = useState('');
  const [compareAfterId, setCompareAfterId] = useState('');
  const [beforePhotoIdx, setBeforePhotoIdx] = useState(0);
  const [afterPhotoIdx, setAfterPhotoIdx] = useState(0);
  const [aiCompareText, setAiCompareText] = useState('');
  const [isComparingAI, setIsComparingAI] = useState(false);

  // 壓縮病灶照片，兼顧清晰度與 Firestore 1MB 上限（單張約 40~65KB）
  const compressFlarePhoto = (dataUrl, maxDim = 640) => new Promise((resolve) => {
    if (!dataUrl) return resolve(null);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.62));
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });

  // 讀取 ad_flares 與 ad_footprints（供自動關聯發作前 24 小時行程與飲食）
  useEffect(() => {
    if (!baseUser || !appUser) return;
    let mounted = true;
    setLoadingData(true);
    Promise.all([
      getDocs(query(collection(db, 'artifacts', appId, 'public', 'data', 'ad_flares'))),
      getDocs(query(collection(db, 'artifacts', appId, 'public', 'data', 'ad_footprints'))).catch(() => ({ docs: [] }))
    ])
      .then(([flareSnap, fpSnap]) => {
        if (!mounted) return;
        const flareList = flareSnap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((d) => d.username === appUser)
          .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        setFlares(flareList);

        const fpList = (fpSnap.docs || [])
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((d) => d.username === appUser)
          .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        setFootprints(fpList);
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoadingData(false);
      });
    return () => { mounted = false; };
  }, [baseUser, appUser, db, appId]);

  // 當有 >= 2 筆發作紀錄時，自動預選最早與最新兩筆供對比
  useEffect(() => {
    if (flares.length >= 2) {
      if (!compareAfterId || !flares.some((f) => f.id === compareAfterId)) {
        setCompareAfterId(flares[0].id);
      }
      if (!compareBeforeId || !flares.some((f) => f.id === compareBeforeId)) {
        setCompareBeforeId(flares[flares.length - 1].id);
      }
    }
  }, [flares]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => () => stopCamera(), []);

  useEffect(() => {
    if (cameraOpen && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [cameraOpen, streamTick]);

  const openCamera = async () => {
    if (photos.length >= 4) {
      showToast(isZh ? '每筆發作快照最多保存 4 張照片' : 'Maximum 4 photos per snapshot', 'error');
      return;
    }
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = mediaStream;
      setCameraOpen(true);
      setStreamTick(Date.now());
    } catch (e) {
      showToast(t('toast_camera_error'), 'error');
      setCameraOpen(false);
    }
  };

  const capturePhoto = async () => {
    if (!videoRef.current || !canvasRef.current || !streamRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const rawUrl = canvas.toDataURL('image/jpeg', 0.85);
    stopCamera();
    const compressed = await compressFlarePhoto(rawUrl, 640);
    if (compressed) {
      setPhotos((prev) => [...prev, compressed].slice(0, 4));
    }
  };

  const handleFileUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const slotsLeft = 4 - photos.length;
    if (slotsLeft <= 0) {
      showToast(isZh ? '每筆發作快照最多保存 4 張照片' : 'Maximum 4 photos per snapshot', 'error');
      return;
    }
    const toProcess = files.slice(0, slotsLeft);
    const compressedList = [];
    for (const file of toProcess) {
      const raw = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (ev) => resolve(ev.target.result);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(file);
      });
      if (raw) {
        const comp = await compressFlarePhoto(raw, 640);
        if (comp) compressedList.push(comp);
      }
    }
    if (compressedList.length > 0) {
      setPhotos((prev) => [...prev, ...compressedList].slice(0, 4));
    }
    e.target.value = '';
  };

  const handleFetchEnvironment = async () => {
    setFetchingEnv(true);
    try {
      const loc = await getSmartLocation(true);
      const [wRes, aRes] = await Promise.all([
        fetch(`https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&current=temperature_2m,relative_humidity_2m`),
        fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${loc.lat}&longitude=${loc.lon}&current=european_aqi`)
      ]);
      if (wRes.ok && aRes.ok) {
        const wData = await wRes.json();
        const aData = await aRes.json();
        setEnvTemp(String(Math.round(wData.current.temperature_2m)));
        setEnvHumid(String(Math.round(wData.current.relative_humidity_2m)));
        setEnvAqi(String(Math.round(aData.current.european_aqi)));
        showToast(isZh ? '已自動帶入所在地溫濕度與空品！' : 'Loaded weather & AQI!');
      } else {
        throw new Error('Weather unavailable');
      }
    } catch (e) {
      showToast(isZh ? '無法取得即時氣象，您也可以手動輸入' : 'Could not fetch weather', 'error');
    }
    setFetchingEnv(false);
  };

  const toggleInList = (setter, val) => {
    setter((prev) => (prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]));
  };

  const resetForm = () => {
    setEditingId(null);
    setOccurredAt(formatLocalDateTime());
    setDurationText(isZh ? '約 1 小時' : '~1 hour');
    setBodyParts([]);
    setCustomBodyPart('');
    setItchLevel(6);
    setPainLevel(3);
    setSkinChanges([]);
    setPhotos([]);
    setEnvTemp('');
    setEnvHumid('');
    setEnvAqi('');
    setNote('');
  };

  const handleSaveFlare = async (e) => {
    e.preventDefault();
    const extraParts = customBodyPart
      .split(/[,，、]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const mergedParts = Array.from(new Set([...bodyParts, ...extraParts]));

    if (mergedParts.length === 0) {
      showToast(isZh ? '請至少選擇或輸入一個發作部位' : 'Please select or enter at least one affected area', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const ts = occurredAt ? new Date(occurredAt).getTime() : Date.now();
      const payload = {
        username: appUser,
        timestamp: Number.isNaN(ts) ? Date.now() : ts,
        durationText: durationText.trim() || (isZh ? '約 1 小時' : '~1 hour'),
        bodyParts: mergedParts,
        itchLevel: Number(itchLevel),
        painLevel: Number(painLevel),
        skinChanges,
        photos,
        env: {
          temp: envTemp !== '' ? Number(envTemp) : null,
          humidity: envHumid !== '' ? Number(envHumid) : null,
          aqi: envAqi !== '' ? Number(envAqi) : null
        },
        note: note.trim()
      };

      if (editingId) {
        await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'ad_flares', editingId), payload);
        setFlares((prev) => prev.map((f) => (f.id === editingId ? { id: editingId, ...payload } : f)).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)));
        showToast(isZh ? '發作快照已更新！' : 'Flare snapshot updated!');
      } else {
        const docRef = await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'ad_flares'), payload);
        setFlares((prev) => [{ id: docRef.id, ...payload }, ...prev].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)));
        addExp(10);
        showToast(isZh ? '已儲存發作快照！系統也會自動與行程足跡交叉比對。' : 'Flare snapshot saved!');
      }
      resetForm();
      setSubTab('history');
    } catch (err) {
      showToast(isZh ? '儲存失敗（若照片較大請試著減少照片張數）' : 'Save failed. Try fewer photos.', 'error');
    }
    setIsSaving(false);
  };

  const handleEditFlare = (rec) => {
    setEditingId(rec.id);
    setOccurredAt(formatLocalDateTime(rec.timestamp || Date.now()));
    setDurationText(rec.durationText || '');
    const presetHits = (rec.bodyParts || []).filter((p) => BODY_PART_PRESETS.includes(p));
    const customHits = (rec.bodyParts || []).filter((p) => !BODY_PART_PRESETS.includes(p));
    setBodyParts(presetHits);
    setCustomBodyPart(customHits.join('、'));
    setItchLevel(rec.itchLevel ?? 5);
    setPainLevel(rec.painLevel ?? 2);
    setSkinChanges(Array.isArray(rec.skinChanges) ? rec.skinChanges : []);
    setPhotos(Array.isArray(rec.photos) ? rec.photos : []);
    setEnvTemp(rec.env?.temp !== null && rec.env?.temp !== undefined ? String(rec.env.temp) : '');
    setEnvHumid(rec.env?.humidity !== null && rec.env?.humidity !== undefined ? String(rec.env.humidity) : '');
    setEnvAqi(rec.env?.aqi !== null && rec.env?.aqi !== undefined ? String(rec.env.aqi) : '');
    setNote(rec.note || '');
    setSubTab('new');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const confirmDeleteFlare = async () => {
    if (!deleteTarget?.id) return;
    setIsDeleting(true);
    try {
      await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'ad_flares', deleteTarget.id));
      setFlares((prev) => prev.filter((f) => f.id !== deleteTarget.id));
      if (editingId === deleteTarget.id) resetForm();
      setDeleteTarget(null);
      showToast(isZh ? '已刪除此筆發作快照' : 'Flare snapshot deleted');
    } catch (e) {
      showToast(isZh ? '刪除失敗，請重試' : 'Delete failed', 'error');
    }
    setIsDeleting(false);
  };

  // 找出該次發作前 24 小時內的「近期行程與飲食」紀錄（串聯模組 1）
  const getLinkedFootprints = (flareTs) => {
    return footprints.filter((fp) => {
      const diff = (flareTs || 0) - (fp.timestamp || 0);
      return diff >= 0 && diff <= 24 * 60 * 60 * 1000;
    });
  };

  const showRedFlag =
    painLevel >= 7 ||
    skinChanges.some((c) => /滲液|腫脹發熱|Oozing|Swelling/i.test(c));

  const getScoreBadge = (val) => {
    if (val >= 7) return 'bg-rose-100 text-rose-700 border-rose-200';
    if (val >= 4) return 'bg-amber-100 text-amber-800 border-amber-200';
    return 'bg-emerald-100 text-emerald-700 border-emerald-200';
  };

  const allLoggedParts = Array.from(new Set(flares.flatMap((f) => f.bodyParts || [])));

  const filteredFlares = flares.filter((f) => {
    if (partFilter !== 'all' && !(f.bodyParts || []).includes(partFilter)) return false;
    if (searchTerm.trim()) {
      const q = searchTerm.trim().toLowerCase();
      const hay = `${(f.bodyParts || []).join(' ')} ${(f.skinChanges || []).join(' ')} ${f.durationText || ''} ${f.note || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  // 前後對比資料
  const beforeRec = flares.find((f) => f.id === compareBeforeId) || null;
  const afterRec = flares.find((f) => f.id === compareAfterId) || null;

  const trendChartData = [...flares]
    .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))
    .slice(-12)
    .map((f) => {
      const d = new Date(f.timestamp || Date.now());
      return {
        date: `${d.getMonth() + 1}/${d.getDate()}`,
        itch: f.itchLevel ?? 0,
        pain: f.painLevel ?? 0
      };
    });

  const handleAICompare = async () => {
    if (!beforeRec || !afterRec) return;
    setIsComparingAI(true);
    setAiCompareText('');
    const prompt = `You are a supportive Atopic Dermatitis care-log assistant for "異起舒膚｜DermaCare".
Compare two flare log records from the same patient so the parent/patient can clearly explain skin changes to their dermatologist during follow-up.
Record A (Earlier - ${new Date(beforeRec.timestamp).toLocaleString('zh-TW')}):
- Body parts: ${(beforeRec.bodyParts || []).join(', ')}
- Duration: ${beforeRec.durationText}
- Itch: ${beforeRec.itchLevel}/10, Pain: ${beforeRec.painLevel}/10
- Skin changes: ${(beforeRec.skinChanges || []).join(', ') || 'None noted'}
- Environment: ${JSON.stringify(beforeRec.env || {})}
- Notes: ${beforeRec.note || 'None'}

Record B (Later - ${new Date(afterRec.timestamp).toLocaleString('zh-TW')}):
- Body parts: ${(afterRec.bodyParts || []).join(', ')}
- Duration: ${afterRec.durationText}
- Itch: ${afterRec.itchLevel}/10, Pain: ${afterRec.painLevel}/10
- Skin changes: ${(afterRec.skinChanges || []).join(', ') || 'None noted'}
- Environment: ${JSON.stringify(afterRec.env || {})}
- Notes: ${afterRec.note || 'None'}

CRITICAL RULES:
- Do NOT diagnose disease or prescribe medication.
- Strictly summarize objective changes between the two dates in ${lang}.
Format cleanly:
1. 📈【癢感與痛感變化】
2. 🩹【部位與皮膚外觀差異】
3. 🩺【回診時給醫師的 30 秒口述摘要】`;

    try {
      const reply = await callGemini(prompt);
      setAiCompareText(reply);
      addExp(5);
    } catch (e) {
      showToast(e.message || (isZh ? '整理失敗，請重試' : 'Comparison failed'), 'error');
    }
    setIsComparingAI(false);
  };

  const formatDateShort = (ts) =>
    new Date(ts).toLocaleString(isZh ? 'zh-TW' : 'en-US', {
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
    });

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-5 relative">
      {/* 照片放大檢視燈箱 */}
      {lightboxPhoto && (
        <div
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 animate-[fadeIn_0.2s_ease-out]"
        >
          <div className="relative max-w-2xl w-full" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxPhoto(null)}
              className="absolute -top-11 right-0 w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition"
            >
              <X size={20} />
            </button>
            <img src={lightboxPhoto} alt="Flare full view" className="w-full max-h-[82vh] object-contain rounded-2xl shadow-2xl bg-black" />
          </div>
        </div>
      )}

      {/* 刪除確認彈窗 */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-sm p-6 shadow-2xl border border-rose-100 text-center animate-[fadeIn_0.2s_ease-out]">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 border border-rose-100 flex items-center justify-center mx-auto mb-3">
              <Trash2 size={24} />
            </div>
            <h3 className="text-lg font-extrabold text-slate-900">{ui.delTitle}</h3>
            <div className="mt-3 p-3 bg-slate-50 rounded-2xl border border-slate-100 text-left text-xs space-y-1">
              <div className="font-bold text-slate-800 truncate">📍 {(deleteTarget.bodyParts || []).join('、')}</div>
              <div className="text-rose-500 font-semibold">
                {isZh ? `癢感 ${deleteTarget.itchLevel}/10 · 痛感 ${deleteTarget.painLevel}/10` : `Itch ${deleteTarget.itchLevel}/10 · Pain ${deleteTarget.painLevel}/10`}
              </div>
            </div>
            <p className="text-xs text-slate-500 mt-3 mb-5">{ui.delDesc}</p>
            <div className="flex gap-3">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition disabled:opacity-50"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={confirmDeleteFlare}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl shadow-sm transition disabled:opacity-50"
              >
                {isDeleting ? '...' : (isZh ? '確認刪除' : 'Delete')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 全螢幕拍照介面 */}
      {cameraOpen && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col animate-[fadeIn_0.2s_ease-out]">
          <div className="flex justify-between items-center p-4 bg-gradient-to-b from-black/80 to-transparent absolute top-0 w-full z-10">
            <button onClick={stopCamera} className="text-white bg-gray-800/80 p-2 rounded-full hover:bg-gray-700 transition">
              <ChevronLeft size={24} />
            </button>
            <span className="text-white font-bold tracking-wider drop-shadow-md">{ui.takePhoto}</span>
            <div className="w-10"></div>
          </div>
          <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover"></video>
          <canvas ref={canvasRef} className="hidden"></canvas>
          <div className="absolute bottom-0 w-full p-8 flex justify-center bg-gradient-to-t from-black/80 to-transparent">
            <button onClick={capturePhoto} className="w-20 h-20 bg-white rounded-full border-4 border-gray-300 shadow-2xl active:scale-95 transition flex items-center justify-center">
              <Camera size={32} className="text-gray-800" />
            </button>
          </div>
        </div>
      )}

      {/* 頁首標題卡 */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            stopCamera();
            setActiveTab('atopic');
            setView('dashboard');
          }}
          className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition shrink-0"
        >
          <ChevronLeft size={22} />
        </button>
        <div className="w-11 h-11 rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-100 flex items-center justify-center shrink-0">
          <Camera size={23} />
        </div>
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 leading-tight">{ui.title}</h2>
          <p className="text-xs text-slate-500 mt-0.5 truncate">{t('tab_atopic')}</p>
        </div>
      </div>

      {/* 三段子分頁切換列 */}
      <div className="grid grid-cols-3 gap-1.5 bg-slate-200/70 p-1.5 rounded-2xl">
        <button
          type="button"
          onClick={() => setSubTab('new')}
          className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition ${
            subTab === 'new' ? 'bg-white text-rose-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Camera size={16} className="shrink-0" />
          <span className="truncate">{ui.tabNew}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('history')}
          className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition ${
            subTab === 'history' ? 'bg-white text-teal-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Clock size={16} className="shrink-0" />
          <span className="truncate">{ui.tabHistory} ({flares.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('compare')}
          className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition ${
            subTab === 'compare' ? 'bg-white text-violet-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ImageIcon size={16} className="shrink-0" />
          <span className="truncate">{ui.tabCompare}</span>
        </button>
      </div>

      {/* ================= 子分頁 1：新增／編輯發作快照 ================= */}
      {subTab === 'new' && (
        <form onSubmit={handleSaveFlare} className="space-y-5 animate-[fadeIn_0.25s_ease-out]">
          {/* 區塊 1：發作照片（多圖拍照與上傳） */}
          <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
                <Camera size={20} className="text-rose-500" />
                {ui.photoTitle}
              </h3>
              <span className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
                {photos.length} / 4
              </span>
            </div>

            <input
              type="file"
              accept="image/*"
              multiple
              ref={fileInputRef}
              onChange={handleFileUpload}
              className="hidden"
            />

            <div className="grid grid-cols-2 gap-3.5">
              <button
                type="button"
                disabled={photos.length >= 4}
                onClick={openCamera}
                className="flex flex-col items-center justify-center p-4 sm:p-5 bg-slate-50/80 rounded-2xl border border-slate-200/80 hover:bg-rose-50/70 hover:border-rose-200 active:scale-95 transition disabled:opacity-40"
              >
                <Camera size={30} className="text-rose-500 mb-1.5" />
                <span className="font-bold text-slate-700 text-sm">{ui.takePhoto}</span>
              </button>
              <button
                type="button"
                disabled={photos.length >= 4}
                onClick={() => fileInputRef.current?.click()}
                className="flex flex-col items-center justify-center p-4 sm:p-5 bg-slate-50/80 rounded-2xl border border-slate-200/80 hover:bg-indigo-50/70 hover:border-indigo-200 active:scale-95 transition disabled:opacity-40"
              >
                <Upload size={30} className="text-indigo-500 mb-1.5" />
                <span className="font-bold text-slate-700 text-sm">{ui.uploadPhoto}</span>
              </button>
            </div>

            {photos.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                {photos.map((srcUrl, idx) => (
                  <div key={idx} className="relative group rounded-2xl overflow-hidden border border-slate-200 aspect-square bg-slate-100">
                    <img
                      src={srcUrl}
                      alt={`Snapshot ${idx + 1}`}
                      onClick={() => setLightboxPhoto(srcUrl)}
                      className="w-full h-full object-cover cursor-pointer group-hover:scale-105 transition-transform duration-200"
                    />
                    <button
                      type="button"
                      onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-slate-900/75 hover:bg-rose-600 text-white flex items-center justify-center shadow-md transition"
                      title={isZh ? '移除照片' : 'Remove photo'}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 區塊 2：發作當下狀況（完全對齊說明書示意圖欄位） */}
          <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-5">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
                <Activity size={20} className="text-rose-500" />
                {ui.statusTitle}
              </h3>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs font-bold px-3 py-1.5 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 transition"
                >
                  {t('cancel')}
                </button>
              )}
            </div>

            {/* 發作時間與持續時間 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">🕒 {ui.flareTime}</label>
                <input
                  type="datetime-local"
                  value={occurredAt}
                  onChange={(e) => setOccurredAt(e.target.value)}
                  className="w-full bg-slate-50/80 focus:bg-white border border-slate-200 p-3 rounded-xl text-sm outline-none focus:ring-2 focus:ring-rose-400"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">⏳ {ui.durationLabel}</label>
                <input
                  type="text"
                  value={durationText}
                  onChange={(e) => setDurationText(e.target.value)}
                  placeholder={ui.durationPh}
                  className="w-full bg-slate-50/80 focus:bg-white border border-slate-200 p-3 rounded-xl text-sm outline-none focus:ring-2 focus:ring-rose-400"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {DURATION_PRESETS.map((dur) => (
                <button
                  key={dur}
                  type="button"
                  onClick={() => setDurationText(dur)}
                  className={`text-xs font-bold px-3 py-1.5 rounded-full border transition ${
                    durationText === dur
                      ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-rose-50'
                  }`}
                >
                  ⏳ {dur}
                </button>
              ))}
            </div>

            {/* 發作部位複選＋自訂輸入 */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-sm font-bold text-slate-700">📍 {ui.bodyPartLabel}</label>
                {((profile?.adFrequentAreas || []).length > 0 || (profile?.adFrequentAreasCustom || '').trim()) && (
                  <button
                    type="button"
                    onClick={() => {
                      const savedPreset = (profile?.adFrequentAreas || []).filter((p) => BODY_PART_PRESETS.includes(p));
                      const savedExtra = [
                        ...(profile?.adFrequentAreas || []).filter((p) => !BODY_PART_PRESETS.includes(p)),
                        ...(profile?.adFrequentAreasCustom || '').split(/[,，、]+/).map((s) => s.trim()).filter(Boolean)
                      ];
                      if (savedPreset.length > 0) setBodyParts((prev) => Array.from(new Set([...prev, ...savedPreset])));
                      if (savedExtra.length > 0) {
                        setCustomBodyPart((prev) => {
                          const existing = prev.split(/[,，、]+/).map((s) => s.trim()).filter(Boolean);
                          return Array.from(new Set([...existing, ...savedExtra])).join('、');
                        });
                      }
                      showToast(isZh ? '✨ 已一鍵帶入檔案設定的常發作部位！' : '✨ Loaded your frequent flare areas!');
                    }}
                    className="text-xs font-extrabold px-3 py-1 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition active:scale-95"
                  >
                    ✨ {isZh ? '一鍵帶入常發部位' : 'Load Frequent Areas'}
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {BODY_PART_PRESETS.map((part) => {
                  const selected = bodyParts.includes(part);
                  return (
                    <button
                      key={part}
                      type="button"
                      onClick={() => toggleInList(setBodyParts, part)}
                      className={`text-xs font-bold px-3 py-1.5 rounded-xl border transition ${
                        selected
                          ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-rose-50'
                      }`}
                    >
                      {selected ? '✓ ' : '+ '}
                      {part}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customBodyPart}
                  onChange={(e) => setCustomBodyPart(e.target.value)}
                  placeholder={ui.bodyPartCustomPh}
                  className="flex-1 bg-slate-50/80 focus:bg-white border border-slate-200 p-2.5 rounded-xl text-sm outline-none focus:ring-2 focus:ring-rose-400"
                />
                <MicButton onResult={(txt) => setCustomBodyPart((p) => (p ? `${p}、${txt}` : txt))} />
              </div>
            </div>

            {/* 癢感 0~10 & 痛感 0~10 雙評分滑桿 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-rose-50/60 border border-rose-200/70 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-extrabold text-rose-700">🔴 {ui.itchLabel}</span>
                  <span className={`text-lg font-black px-3 py-0.5 rounded-xl border ${getScoreBadge(itchLevel)}`}>
                    {itchLevel}
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="10"
                  value={itchLevel}
                  onChange={(e) => setItchLevel(Number(e.target.value))}
                  className="w-full accent-rose-600"
                />
                <div className="flex justify-between text-[11px] font-bold text-slate-400">
                  <span>0 ({isZh ? '不癢' : 'None'})</span>
                  <span>5 ({isZh ? '中度' : 'Mod'})</span>
                  <span>10 ({isZh ? '極度劇癢' : 'Severe'})</span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200/70 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-extrabold text-amber-800">⚡ {ui.painLabel}</span>
                  <span className={`text-lg font-black px-3 py-0.5 rounded-xl border ${getScoreBadge(painLevel)}`}>
                    {painLevel}
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="10"
                  value={painLevel}
                  onChange={(e) => setPainLevel(Number(e.target.value))}
                  className="w-full accent-amber-500"
                />
                <div className="flex justify-between text-[11px] font-bold text-slate-400">
                  <span>0 ({isZh ? '不痛' : 'None'})</span>
                  <span>5 ({isZh ? '刺痛' : 'Stinging'})</span>
                  <span>10 ({isZh ? '劇痛' : 'Severe'})</span>
                </div>
              </div>
            </div>

            {/* 當下皮膚變化複選 */}
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">🩹 {ui.skinChangeLabel}</label>
              <div className="flex flex-wrap gap-2">
                {SKIN_CHANGE_PRESETS.map((sc) => {
                  const selected = skinChanges.includes(sc);
                  return (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => toggleInList(setSkinChanges, sc)}
                      className={`text-xs font-bold px-3 py-1.5 rounded-xl border transition ${
                        selected
                          ? 'bg-violet-600 text-white border-violet-600 shadow-sm'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-violet-50'
                      }`}
                    >
                      {selected ? '✓ ' : '+ '}
                      {sc}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 紅旗警訊提醒 */}
            {showRedFlag && (
              <div className="p-4 rounded-2xl bg-rose-50 border-2 border-rose-300 flex items-start gap-3 animate-[fadeIn_0.25s_ease-out]">
                <AlertTriangle size={22} className="text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="text-sm font-extrabold text-rose-700">{ui.redFlagTitle}</div>
                  <p className="text-xs text-rose-800/90 leading-relaxed">{ui.redFlagDesc}</p>
                </div>
              </div>
            )}

            {/* 環境資訊快速帶入 */}
            <div className="bg-slate-50/80 p-4 rounded-2xl border border-slate-200/70 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-700">🌡️ {ui.envLabel}</span>
                <button
                  type="button"
                  disabled={fetchingEnv}
                  onClick={handleFetchEnvironment}
                  className="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-sm transition disabled:opacity-50 flex items-center gap-1.5"
                >
                  <MapPin size={14} />
                  <span>{fetchingEnv ? ui.fetchingEnv : ui.fetchEnvBtn}</span>
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">{isZh ? '溫度 (°C)' : 'Temp (°C)'}</label>
                  <input
                    type="number"
                    placeholder="28"
                    value={envTemp}
                    onChange={(e) => setEnvTemp(e.target.value)}
                    className="w-full bg-white border border-slate-200 px-3 py-2 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">{isZh ? '濕度 (%)' : 'Humid (%)'}</label>
                  <input
                    type="number"
                    placeholder="70"
                    value={envHumid}
                    onChange={(e) => setEnvHumid(e.target.value)}
                    className="w-full bg-white border border-slate-200 px-3 py-2 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">AQI</label>
                  <input
                    type="number"
                    placeholder="35"
                    value={envAqi}
                    onChange={(e) => setEnvAqi(e.target.value)}
                    className="w-full bg-white border border-slate-200 px-3 py-2 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-sky-400"
                  />
                </div>
              </div>
            </div>

            {/* 補充備註 */}
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1.5">📝 {ui.noteLabel}</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={ui.notePh}
                  className="flex-1 bg-slate-50/80 focus:bg-white border border-slate-200 p-3 rounded-xl text-sm outline-none focus:ring-2 focus:ring-rose-400"
                />
                <MicButton onResult={(txt) => setNote((n) => (n ? `${n} ${txt}` : txt))} />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="w-full py-3.5 bg-rose-600 hover:bg-rose-700 text-white font-extrabold rounded-2xl shadow-md transition active:scale-[0.98] disabled:opacity-50"
            >
              {isSaving ? '...' : editingId ? ui.updateBtn : ui.saveBtn}
            </button>
          </div>
        </form>
      )}

      {/* ================= 子分頁 2：發作日誌與相簿時間軸 ================= */}
      {subTab === 'history' && (
        <div className="space-y-5 animate-[fadeIn_0.25s_ease-out]">
          {/* 搜尋與部位篩選列 */}
          {flares.length > 0 && (
            <div className="bg-white p-4 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-3">
              <div className="relative">
                <Search size={16} className="text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={ui.searchPh}
                  className="w-full pl-9 pr-8 py-2.5 bg-slate-50/80 focus:bg-white border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-rose-400"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
              {allLoggedParts.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPartFilter('all')}
                    className={`text-xs font-bold px-3 py-1 rounded-full border transition ${
                      partFilter === 'all' ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    {isZh ? '全部部位' : 'All Areas'} ({flares.length})
                  </button>
                  {allLoggedParts.map((part) => (
                    <button
                      key={part}
                      type="button"
                      onClick={() => setPartFilter(part)}
                      className={`text-xs font-bold px-3 py-1 rounded-full border transition ${
                        partFilter === part ? 'bg-rose-600 text-white border-rose-600' : 'bg-slate-50 text-slate-600 border-slate-200'
                      }`}
                    >
                      {part}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {loadingData ? (
            <div className="bg-white rounded-3xl p-10 text-center text-sm font-bold text-slate-400 animate-pulse">Loading...</div>
          ) : filteredFlares.length === 0 ? (
            <div className="bg-white rounded-3xl p-10 text-center border border-dashed border-slate-200 space-y-3">
              <Camera size={36} className="text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-400">{ui.emptyHistory}</p>
              <button
                type="button"
                onClick={() => setSubTab('new')}
                className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold rounded-xl shadow-sm transition"
              >
                {ui.tabNew}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredFlares.map((rec) => {
                const linkedFps = getLinkedFootprints(rec.timestamp);
                const photoList = Array.isArray(rec.photos) ? rec.photos : [];
                return (
                  <div
                    key={rec.id}
                    className="bg-white rounded-3xl p-5 shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-4"
                  >
                    {/* 頂部時間、持續時長與操作鈕 */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-extrabold text-slate-500 flex items-center gap-1">
                            <Clock size={13} /> {formatDateShort(rec.timestamp)}
                          </span>
                          {rec.durationText && (
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                              ⏳ {rec.durationText}
                            </span>
                          )}
                        </div>
                        <div className="font-extrabold text-base sm:text-lg text-slate-900 break-words">
                          📍 {(rec.bodyParts || []).join('、')}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleEditFlare(rec)}
                          className="p-2 rounded-xl bg-slate-50 hover:bg-rose-50 border border-slate-200 text-slate-500 hover:text-rose-600 transition"
                          title={isZh ? '編輯' : 'Edit'}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(rec)}
                          className="p-2 rounded-xl bg-slate-50 hover:bg-rose-50 border border-slate-200 text-slate-500 hover:text-rose-600 transition"
                          title={isZh ? '刪除' : 'Delete'}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>

                    {/* 照片縮圖格（點擊可放大檢視） */}
                    {photoList.length > 0 && (
                      <div className={`grid gap-2.5 ${photoList.length === 1 ? 'grid-cols-1 max-w-sm' : photoList.length === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
                        {photoList.map((pUrl, idx) => (
                          <div
                            key={idx}
                            onClick={() => setLightboxPhoto(pUrl)}
                            className="relative rounded-2xl overflow-hidden border border-slate-200 aspect-[4/3] bg-slate-100 cursor-pointer group"
                          >
                            <img src={pUrl} alt={`Flare ${idx + 1}`} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200" />
                            <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-full bg-black/60 text-white text-[10px] font-bold flex items-center gap-1">
                              <Eye size={10} /> {idx + 1}/{photoList.length}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* 癢感與痛感視覺進度條 */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3 rounded-2xl bg-rose-50/60 border border-rose-100">
                        <div className="flex justify-between text-xs font-extrabold text-rose-700 mb-1.5">
                          <span>🔴 {isZh ? '癢感' : 'Itch'}</span>
                          <span>{rec.itchLevel ?? 0} / 10</span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-rose-100 overflow-hidden">
                          <div className="h-full rounded-full bg-rose-500" style={{ width: `${Math.min(100, (rec.itchLevel ?? 0) * 10)}%` }} />
                        </div>
                      </div>
                      <div className="p-3 rounded-2xl bg-amber-50/60 border border-amber-100">
                        <div className="flex justify-between text-xs font-extrabold text-amber-800 mb-1.5">
                          <span>⚡ {isZh ? '痛感' : 'Pain'}</span>
                          <span>{rec.painLevel ?? 0} / 10</span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-amber-100 overflow-hidden">
                          <div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.min(100, (rec.painLevel ?? 0) * 10)}%` }} />
                        </div>
                      </div>
                    </div>

                    {/* 皮膚變化與環境標籤 */}
                    <div className="flex flex-wrap gap-1.5">
                      {(rec.skinChanges || []).map((sc, idx) => (
                        <span key={idx} className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-violet-50 text-violet-700 border border-violet-200">
                          🩹 {sc}
                        </span>
                      ))}
                      {rec.env?.temp !== null && rec.env?.temp !== undefined && (
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-100">
                          🌡️ {rec.env.temp}°C
                        </span>
                      )}
                      {rec.env?.humidity !== null && rec.env?.humidity !== undefined && (
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-100">
                          💧 {rec.env.humidity}%
                        </span>
                      )}
                      {rec.env?.aqi !== null && rec.env?.aqi !== undefined && (
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-100">
                          🍃 AQI {rec.env.aqi}
                        </span>
                      )}
                    </div>

                    {rec.note && <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">📝 {rec.note}</p>}

                    {/* 自動串聯：發作前 24 小時內的近期行程與飲食線索 */}
                    {linkedFps.length > 0 && (
                      <div className="p-3.5 rounded-2xl bg-teal-50/60 border border-teal-200/70 space-y-1.5">
                        <div className="text-xs font-extrabold text-teal-800 flex items-center gap-1.5">
                          <Navigation size={13} />
                          {isZh ? `發作前 24 小時內的行程與飲食足跡（${linkedFps.length} 筆）` : `Itinerary & Diet Within 24h Prior (${linkedFps.length})`}
                        </div>
                        {linkedFps.slice(0, 3).map((fp) => (
                          <div key={fp.id} className="text-xs text-slate-700 flex flex-wrap items-center gap-2">
                            <span className="font-bold">📍 {fp.place}</span>
                            {fp.diet && <span>🍽️ {fp.diet}</span>}
                            {(fp.activities || []).length > 0 && <span className="text-slate-500">({fp.activities.join('、')})</span>}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* 底部操作列：分享 LINE ＋ 設為前後對比 */}
                    <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleSendToLine(
                            `📸 異起舒膚｜DermaCare 發作快照紀錄\n🕒 時間：${formatDateShort(rec.timestamp)}（${rec.durationText || '-'}）\n📍 部位：${(rec.bodyParts || []).join('、')}\n🔴 癢感：${rec.itchLevel}/10｜⚡ 痛感：${rec.painLevel}/10\n🩹 皮膚變化：${(rec.skinChanges || []).join('、') || '無'}${rec.note ? `\n📝 備註：${rec.note}` : ''}`
                          )
                        }
                        className="flex-1 py-2 px-3 rounded-xl bg-[#06C755] hover:bg-[#05b34c] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
                      >
                        <Share2 size={14} /> {t('send_line')}
                      </button>
                      {flares.length >= 2 && (
                        <button
                          type="button"
                          onClick={() => {
                            setCompareAfterId(rec.id);
                            setAfterPhotoIdx(0);
                            setSubTab('compare');
                          }}
                          className="py-2 px-3.5 rounded-xl bg-violet-50 hover:bg-violet-100 text-violet-700 border border-violet-200 text-xs font-bold flex items-center gap-1.5 transition"
                        >
                          <ImageIcon size={14} /> {isZh ? '前後對比' : 'Compare'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================= 子分頁 3：前後照片與症狀對比 ================= */}
      {subTab === 'compare' && (
        <div className="space-y-6 animate-[fadeIn_0.25s_ease-out]">
          {/* 癢感 vs 痛感 變化趨勢折線圖 */}
          {trendChartData.length >= 2 && (
            <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100">
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 mb-3 flex items-center gap-2">
                <Activity size={19} className="text-rose-500" />
                {isZh ? '癢感與痛感歷次變化趨勢 (0–10)' : 'Itch & Pain Score Trend (0–10)'}
              </h3>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendChartData} margin={{ top: 10, right: 12, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 10]} allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgb(0 0 0 / 0.1)' }} />
                    <Line type="monotone" dataKey="itch" name={isZh ? '癢感' : 'Itch'} stroke="#e11d48" strokeWidth={3} dot={{ r: 4 }} />
                    <Line type="monotone" dataKey="pain" name={isZh ? '痛感' : 'Pain'} stroke="#f59e0b" strokeWidth={3} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* 兩日期照片與分數並排對比卡 */}
          <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-5">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
                <ImageIcon size={20} className="text-violet-600" />
                {ui.tabCompare}
              </h3>
              <p className="text-xs text-slate-500 mt-1">{ui.compareHint}</p>
            </div>

            {flares.length < 2 ? (
              <div className="p-8 rounded-2xl bg-slate-50/80 border border-dashed border-slate-200 text-center space-y-3">
                <ImageIcon size={34} className="text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-slate-500">{ui.compareNeedTwo}</p>
                <button
                  type="button"
                  onClick={() => setSubTab('new')}
                  className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm rounded-xl shadow-sm transition"
                >
                  {ui.tabNew}
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* 左欄：前期快照 */}
                  <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-3">
                    <label className="block text-xs font-extrabold text-slate-600">{ui.beforeLabel}</label>
                    <select
                      value={compareBeforeId}
                      onChange={(e) => {
                        setCompareBeforeId(e.target.value);
                        setBeforePhotoIdx(0);
                        setAiCompareText('');
                      }}
                      className="w-full bg-white border border-slate-200 p-2.5 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-violet-400"
                    >
                      {flares.map((f) => (
                        <option key={f.id} value={f.id}>
                          {formatDateShort(f.timestamp)} · {(f.bodyParts || []).slice(0, 2).join('、')} ({isZh ? '癢' : 'I'}:{f.itchLevel})
                        </option>
                      ))}
                    </select>

                    {beforeRec && (
                      <div className="space-y-2.5">
                        {beforeRec.photos && beforeRec.photos.length > 0 ? (
                          <div className="space-y-2">
                            <img
                              src={beforeRec.photos[Math.min(beforePhotoIdx, beforeRec.photos.length - 1)]}
                              alt="Before"
                              onClick={() => setLightboxPhoto(beforeRec.photos[Math.min(beforePhotoIdx, beforeRec.photos.length - 1)])}
                              className="w-full h-52 object-cover rounded-2xl border border-slate-200 cursor-pointer"
                            />
                            {beforeRec.photos.length > 1 && (
                              <div className="flex gap-1.5">
                                {beforeRec.photos.map((p, i) => (
                                  <button
                                    key={i}
                                    type="button"
                                    onClick={() => setBeforePhotoIdx(i)}
                                    className={`w-12 h-12 rounded-xl overflow-hidden border-2 ${beforePhotoIdx === i ? 'border-violet-500' : 'border-transparent opacity-70'}`}
                                  >
                                    <img src={p} alt="" className="w-full h-full object-cover" />
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="h-52 rounded-2xl bg-white border border-dashed border-slate-200 flex items-center justify-center text-xs font-bold text-slate-400">
                            {isZh ? '此筆紀錄無附照片' : 'No photo attached'}
                          </div>
                        )}
                        <div className="text-xs font-bold text-slate-700">📍 {(beforeRec.bodyParts || []).join('、')}</div>
                        <div className="flex gap-2">
                          <span className={`text-xs font-extrabold px-2.5 py-1 rounded-lg border ${getScoreBadge(beforeRec.itchLevel ?? 0)}`}>
                            🔴 {isZh ? '癢感' : 'Itch'} {beforeRec.itchLevel ?? 0}/10
                          </span>
                          <span className={`text-xs font-extrabold px-2.5 py-1 rounded-lg border ${getScoreBadge(beforeRec.painLevel ?? 0)}`}>
                            ⚡ {isZh ? '痛感' : 'Pain'} {beforeRec.painLevel ?? 0}/10
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {(beforeRec.skinChanges || []).map((sc, i) => (
                            <span key={i} className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600">{sc}</span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 右欄：近期快照 */}
                  <div className="p-4 rounded-2xl bg-violet-50/40 border border-violet-200/80 space-y-3">
                    <label className="block text-xs font-extrabold text-violet-700">{ui.afterLabel}</label>
                    <select
                      value={compareAfterId}
                      onChange={(e) => {
                        setCompareAfterId(e.target.value);
                        setAfterPhotoIdx(0);
                        setAiCompareText('');
                      }}
                      className="w-full bg-white border border-violet-200 p-2.5 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-violet-400"
                    >
                      {flares.map((f) => (
                        <option key={f.id} value={f.id}>
                          {formatDateShort(f.timestamp)} · {(f.bodyParts || []).slice(0, 2).join('、')} ({isZh ? '癢' : 'I'}:{f.itchLevel})
                        </option>
                      ))}
                    </select>

                    {afterRec && (
                      <div className="space-y-2.5">
                        {afterRec.photos && afterRec.photos.length > 0 ? (
                          <div className="space-y-2">
                            <img
                              src={afterRec.photos[Math.min(afterPhotoIdx, afterRec.photos.length - 1)]}
                              alt="After"
                              onClick={() => setLightboxPhoto(afterRec.photos[Math.min(afterPhotoIdx, afterRec.photos.length - 1)])}
                              className="w-full h-52 object-cover rounded-2xl border border-violet-200 cursor-pointer"
                            />
                            {afterRec.photos.length > 1 && (
                              <div className="flex gap-1.5">
                                {afterRec.photos.map((p, i) => (
                                  <button
                                    key={i}
                                    type="button"
                                    onClick={() => setAfterPhotoIdx(i)}
                                    className={`w-12 h-12 rounded-xl overflow-hidden border-2 ${afterPhotoIdx === i ? 'border-violet-500' : 'border-transparent opacity-70'}`}
                                  >
                                    <img src={p} alt="" className="w-full h-full object-cover" />
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="h-52 rounded-2xl bg-white border border-dashed border-violet-200 flex items-center justify-center text-xs font-bold text-slate-400">
                            {isZh ? '此筆紀錄無附照片' : 'No photo attached'}
                          </div>
                        )}
                        <div className="text-xs font-bold text-slate-700">📍 {(afterRec.bodyParts || []).join('、')}</div>
                        <div className="flex gap-2">
                          <span className={`text-xs font-extrabold px-2.5 py-1 rounded-lg border ${getScoreBadge(afterRec.itchLevel ?? 0)}`}>
                            🔴 {isZh ? '癢感' : 'Itch'} {afterRec.itchLevel ?? 0}/10
                          </span>
                          <span className={`text-xs font-extrabold px-2.5 py-1 rounded-lg border ${getScoreBadge(afterRec.painLevel ?? 0)}`}>
                            ⚡ {isZh ? '痛感' : 'Pain'} {afterRec.painLevel ?? 0}/10
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {(afterRec.skinChanges || []).map((sc, i) => (
                            <span key={i} className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white border border-violet-200 text-violet-700">{sc}</span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* 分數變化差異總結列 */}
                {beforeRec && afterRec && (
                  <div className="grid grid-cols-2 gap-3">
                    {(() => {
                      const itchDiff = (afterRec.itchLevel ?? 0) - (beforeRec.itchLevel ?? 0);
                      const painDiff = (afterRec.painLevel ?? 0) - (beforeRec.painLevel ?? 0);
                      const fmtDiff = (d) => (d > 0 ? `+${d}` : String(d));
                      return (
                        <>
                          <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200 text-center">
                            <div className="text-xs font-bold text-slate-500">{isZh ? '癢感分數變化' : 'Itch Change'}</div>
                            <div className={`text-xl font-black mt-0.5 ${itchDiff < 0 ? 'text-emerald-600' : itchDiff > 0 ? 'text-rose-600' : 'text-slate-700'}`}>
                              {beforeRec.itchLevel ?? 0} → {afterRec.itchLevel ?? 0} ({fmtDiff(itchDiff)})
                            </div>
                          </div>
                          <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200 text-center">
                            <div className="text-xs font-bold text-slate-500">{isZh ? '痛感分數變化' : 'Pain Change'}</div>
                            <div className={`text-xl font-black mt-0.5 ${painDiff < 0 ? 'text-emerald-600' : painDiff > 0 ? 'text-rose-600' : 'text-slate-700'}`}>
                              {beforeRec.painLevel ?? 0} → {afterRec.painLevel ?? 0} ({fmtDiff(painDiff)})
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                )}

                {/* AI 整理兩次差異供回診口述 */}
                <button
                  type="button"
                  disabled={isComparingAI || !beforeRec || !afterRec}
                  onClick={handleAICompare}
                  className="w-full py-3.5 bg-violet-600 hover:bg-violet-700 text-white font-extrabold rounded-2xl shadow-md transition disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <Sparkles size={18} />
                  <span>{isComparingAI ? ui.aiCompareLoading : ui.aiCompareBtn}</span>
                </button>

                {aiCompareText && (
                  <div className="p-5 rounded-2xl bg-indigo-50/50 border border-indigo-100 space-y-4 animate-[fadeIn_0.3s_ease-out]">
                    <div className="text-sm sm:text-base text-slate-800 whitespace-pre-wrap leading-relaxed">
                      {aiCompareText}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSendToLine(`📸 異起舒膚｜DermaCare 前後發作差異摘要：\n\n${aiCompareText}`)}
                      className="w-full py-3 bg-[#06C755] hover:bg-[#05b34c] text-white font-bold rounded-xl shadow-sm transition flex items-center justify-center gap-2"
                    >
                      <Share2 size={18} /> {t('send_line')}
                    </button>
                  </div>
                )}
              </>
            )}

            {/* 醫療界線固定聲明 */}
            <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/80 text-xs text-slate-500 leading-relaxed flex items-start gap-2">
              <AlertCircle size={16} className="text-slate-400 shrink-0 mt-0.5" />
              <span>{ui.disclaimer}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* 🩺 異位性皮膚炎專屬模組 3：Po-SCORAD、用藥與處置追蹤（互動人體圖＋極簡雙頁設計） */
const ADF3PoScoradMedsView = () => {
  const {
    baseUser, appUser, db, appId, profile, lang, t, darkMode,
    setView, setActiveTab, showToast, addExp, handleSendToLine
  } = useAppContext();

  const isZh = lang.startsWith('zh');
  const formatLocalDateTime = (ms = Date.now()) => {
    const d = new Date(ms);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  // 標準 Po-SCORAD Rule of Nines 人體區塊（正面 50% + 背面 50% = 100%）
  const BODY_ZONES = [
    // 正面（共 50%）
    { id: 'head_f', side: 'front', pct: 4.5, name: isZh ? '臉／頸前' : 'Face / Neck' },
    { id: 'trunk_f', side: 'front', pct: 18, name: isZh ? '胸腹' : 'Chest / Belly' },
    { id: 'rarm_f', side: 'front', pct: 4.5, name: isZh ? '右手臂前' : 'R. Arm (F)' },
    { id: 'larm_f', side: 'front', pct: 4.5, name: isZh ? '左手臂前' : 'L. Arm (F)' },
    { id: 'groin', side: 'front', pct: 0.5, name: isZh ? '鼠蹊部' : 'Groin' },
    { id: 'rleg_f', side: 'front', pct: 9, name: isZh ? '右腿前' : 'R. Leg (F)' },
    { id: 'lleg_f', side: 'front', pct: 9, name: isZh ? '左腿前' : 'L. Leg (F)' },
    // 背面（共 50%）
    { id: 'head_b', side: 'back', pct: 4.5, name: isZh ? '後腦／後頸' : 'Back Head / Neck' },
    { id: 'trunk_b', side: 'back', pct: 18.5, name: isZh ? '背部／臀部' : 'Back / Buttocks' },
    { id: 'larm_b', side: 'back', pct: 4.5, name: isZh ? '左手臂後' : 'L. Arm (B)' },
    { id: 'rarm_b', side: 'back', pct: 4.5, name: isZh ? '右手臂後' : 'R. Arm (B)' },
    { id: 'lleg_b', side: 'back', pct: 9, name: isZh ? '左腿後／膝窩' : 'L. Leg (B)' },
    { id: 'rleg_b', side: 'back', pct: 9, name: isZh ? '右腿後／膝窩' : 'R. Leg (B)' }
  ];

  // PO-SCORAD 6 項客觀外觀症狀（每項 0–3 分，滿分 18）
  const SIGN_ITEMS = [
    { key: 'dryness', label: isZh ? '乾燥脫屑' : 'Dryness' },
    { key: 'redness', label: isZh ? '泛紅紅斑' : 'Redness' },
    { key: 'swelling', label: isZh ? '腫脹丘疹' : 'Swelling' },
    { key: 'crusting', label: isZh ? '結痂滲液' : 'Crusting / Oozing' },
    { key: 'scratch', label: isZh ? '抓痕破皮' : 'Scratch Marks' },
    { key: 'thickening', label: isZh ? '皮膚增厚' : 'Thickening' }
  ];

  const SIGN_LEVELS = isZh
    ? ['無', '輕', '中', '重']
    : ['0', '1', '2', '3'];

  const savedProfileMeds = Array.from(new Set([
    ...(Array.isArray(profile?.adRegularMeds) ? profile.adRegularMeds : []),
    ...(profile?.adRegularMedsCustom || '').split(/[,，、]+/).map((s) => s.trim()).filter(Boolean)
  ]));

  const DEFAULT_MED_PRESETS = isZh
    ? ['類固醇藥膏', '非類固醇藥膏', '保濕修護乳液', '口服抗組織胺']
    : ['Steroid Ointment', 'Non-Steroid Cream', 'Moisturizer', 'Oral Antihistamine'];

  const MED_PRESETS = Array.from(new Set([...savedProfileMeds, ...DEFAULT_MED_PRESETS]));

  const mapFrequentAreasToZones = () => {
    const rawAreas = [
      ...(Array.isArray(profile?.adFrequentAreas) ? profile.adFrequentAreas : []),
      ...(profile?.adFrequentAreasCustom || '').split(/[,，、]+/).map((s) => s.trim()).filter(Boolean)
    ];
    const zoneSet = new Set();
    rawAreas.forEach((area) => {
      if (/左手肘|Left Inner Elbow/i.test(area)) zoneSet.add('larm_f');
      if (/右手肘|Right Inner Elbow/i.test(area)) zoneSet.add('rarm_f');
      if (/左膝窩|Left Behind Knee/i.test(area)) zoneSet.add('lleg_b');
      if (/右膝窩|Right Behind Knee/i.test(area)) zoneSet.add('rleg_b');
      if (/臉|下巴|眼|Cheek|Chin|Face/i.test(area)) zoneSet.add('head_f');
      if (/頸|耳後|Neck|Ear/i.test(area)) { zoneSet.add('head_f'); zoneSet.add('head_b'); }
      if (/手腕|手背|手指|Wrist|Hand/i.test(area)) { zoneSet.add('larm_b'); zoneSet.add('rarm_b'); }
      if (/腳踝|足背|Ankle|Feet/i.test(area)) { zoneSet.add('lleg_f'); zoneSet.add('rleg_f'); }
      if (/軀幹|胸|腹|Torso/i.test(area)) zoneSet.add('trunk_f');
      if (/背|臀|Back/i.test(area)) zoneSet.add('trunk_b');
    });
    return Array.from(zoneSet);
  };

  const MED_FORMS = isZh
    ? ['藥膏', '乳液', '口服', '洗劑']
    : ['Ointment', 'Lotion', 'Oral', 'Wash'];

  const CARE_PRESETS = isZh
    ? ['🧊 冰敷', '🚿 溫涼水清洗', '🧴 濕敷保濕', '🌬️ 輕拍舒緩']
    : ['🧊 Ice Pack', '🚿 Cool Rinse', '🧴 Wet Wrap', '🌬️ Gentle Pat'];

  const PART_QUICK = isZh
    ? ['患部局部', '手肘／膝窩', '臉頸部', '全身']
    : ['Affected Spot', 'Elbows / Knees', 'Face / Neck', 'Full Body'];

  const FEELING_OPTIONS = [
    { val: 'much_better', icon: '😊', label: isZh ? '明顯改善' : 'Much Better' },
    { val: 'slightly_better', icon: '🙂', label: isZh ? '稍微改善' : 'Slightly Better' },
    { val: 'no_change', icon: '😐', label: isZh ? '無明顯變化' : 'No Change' },
    { val: 'discomfort', icon: '😣', label: isZh ? '刺痛／不適' : 'Stinging / Worse' }
  ];

  const ui = {
    title: t('ad_m3_title'),
    tabScorad: isZh ? 'Po-SCORAD 自評' : 'Po-SCORAD',
    tabMeds: isZh ? '用藥與處置' : 'Meds & Relief',
    disclaimer: isZh
      ? '醫療界線聲明：Po-SCORAD 自評分數與用藥處置紀錄僅供長期居家病程觀察與醫師回診參考，請勿自行停藥或增減處方劑量。'
      : 'Medical Boundary Notice: Po-SCORAD scores and treatment logs are for home tracking and doctor visits only. Always follow your dermatologist’s prescription.'
  };

  // 只保留 2 個清爽主分頁：Po-SCORAD 自評 / 用藥與處置
  const [subTab, setSubTab] = useState('scorad'); // 'scorad' | 'meds'
  const [scoradLogs, setScoradLogs] = useState([]);
  const [treatmentLogs, setTreatmentLogs] = useState([]);
  const [loadingData, setLoadingData] = useState(false);

  // ================= 分頁 1：Po-SCORAD 自評狀態 =================
  const [selectedZones, setSelectedZones] = useState([]);
  const [signs, setSigns] = useState({
    dryness: 1,
    redness: 1,
    swelling: 0,
    crusting: 0,
    scratch: 1,
    thickening: 0
  });
  const [itchC, setItchC] = useState(4);
  const [sleepC, setSleepC] = useState(3);
  const [savingScorad, setSavingScorad] = useState(false);

  // ================= 分頁 2：用藥與非藥物處置狀態 =================
  const [txCategory, setTxCategory] = useState('med'); // 'med' | 'care'
  const [txName, setTxName] = useState('');
  const [txForm, setTxForm] = useState(isZh ? '藥膏' : 'Ointment');
  const [txPart, setTxPart] = useState(isZh ? '患部局部' : 'Affected Spot');
  const [txFeeling, setTxFeeling] = useState('slightly_better');
  const [txNote, setTxNote] = useState('');
  const [showTxTime, setShowTxTime] = useState(false);
  const [txTime, setTxTime] = useState(() => formatLocalDateTime());
  const [editingTxId, setEditingTxId] = useState(null);
  const [savingTx, setSavingTx] = useState(false);
  const [txFilter, setTxFilter] = useState('all'); // 'all' | 'med' | 'care'

  // 刪除確認彈窗（共用）
  const [deleteTarget, setDeleteTarget] = useState(null); // { type: 'scorad' | 'tx', item }
  const [isDeleting, setIsDeleting] = useState(false);

  // 讀取 Firestore 紀錄
  useEffect(() => {
    if (!baseUser || !appUser) return;
    let mounted = true;
    setLoadingData(true);
    Promise.all([
      getDocs(query(collection(db, 'artifacts', appId, 'public', 'data', 'ad_poscorad'))).catch(() => ({ docs: [] })),
      getDocs(query(collection(db, 'artifacts', appId, 'public', 'data', 'ad_treatments'))).catch(() => ({ docs: [] }))
    ])
      .then(([scSnap, txSnap]) => {
        if (!mounted) return;
        const scList = (scSnap.docs || [])
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((d) => d.username === appUser)
          .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        setScoradLogs(scList);

        const txList = (txSnap.docs || [])
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((d) => d.username === appUser)
          .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        setTreatmentLogs(txList);
      })
      .finally(() => {
        if (mounted) setLoadingData(false);
      });
    return () => { mounted = false; };
  }, [baseUser, appUser, db, appId]);

  // 計算 Po-SCORAD 公式：A/5 + 7*B/2 + C（滿分 103）
  const areaA = Math.min(
    100,
    Math.round(
      selectedZones.reduce((sum, zid) => {
        const found = BODY_ZONES.find((z) => z.id === zid);
        return sum + (found ? found.pct : 0);
      }, 0) * 10
    ) / 10
  );
  const intensityB = Object.values(signs).reduce((s, v) => s + Number(v || 0), 0);
  const subjectiveC = Number(itchC) + Number(sleepC);
  const totalScorad = Math.min(103, Math.round((areaA / 5 + (7 * intensityB) / 2 + subjectiveC) * 10) / 10);

  const getSeverityInfo = (score) => {
    if (score > 50) {
      return {
        key: 'severe',
        label: isZh ? '重度' : 'Severe',
        badge: 'bg-rose-100 text-rose-700 border-rose-200',
        text: 'text-rose-600'
      };
    }
    if (score >= 25) {
      return {
        key: 'moderate',
        label: isZh ? '中度' : 'Moderate',
        badge: 'bg-amber-100 text-amber-800 border-amber-200',
        text: 'text-amber-600'
      };
    }
    return {
      key: 'mild',
      label: isZh ? '輕度' : 'Mild',
      badge: 'bg-emerald-100 text-emerald-700 border-emerald-200',
      text: 'text-emerald-600'
    };
  };

  const liveSeverity = getSeverityInfo(totalScorad);
  const gaugeLeftPct = Math.min(97, Math.max(3, Math.round((totalScorad / 103) * 100)));

  const toggleZone = (zid) => {
    setSelectedZones((prev) => (prev.includes(zid) ? prev.filter((x) => x !== zid) : [...prev, zid]));
  };

  const handleSaveScorad = async () => {
    if (selectedZones.length === 0 && intensityB === 0 && subjectiveC === 0) {
      showToast(isZh ? '請先點擊人體圖標記患部或調整症狀分數' : 'Please mark body areas or adjust symptom scores', 'error');
      return;
    }
    setSavingScorad(true);
    try {
      const zoneNames = selectedZones
        .map((id) => BODY_ZONES.find((z) => z.id === id)?.name)
        .filter(Boolean);
      const payload = {
        username: appUser,
        timestamp: Date.now(),
        selectedZones,
        zoneNames,
        areaA,
        signs,
        intensityB,
        itchC: Number(itchC),
        sleepC: Number(sleepC),
        totalScore: totalScorad,
        severity: liveSeverity.key
      };
      const docRef = await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'ad_poscorad'), payload);
      setScoradLogs((prev) => [{ id: docRef.id, ...payload }, ...prev]);
      addExp(10);
      showToast(
        isZh
          ? `✅ 已儲存 Po-SCORAD 自評：${totalScorad} 分（${liveSeverity.label}）`
          : `✅ Saved Po-SCORAD: ${totalScorad} (${liveSeverity.label})`
      );
    } catch (e) {
      showToast(isZh ? '儲存失敗，請重試' : 'Failed to save', 'error');
    }
    setSavingScorad(false);
  };

  // ================= 用藥與非藥物處置儲存 =================
  const resetTxForm = () => {
    setTxName('');
    setTxForm(isZh ? '藥膏' : 'Ointment');
    setTxPart(isZh ? '患部局部' : 'Affected Spot');
    setTxFeeling('slightly_better');
    setTxNote('');
    setShowTxTime(false);
    setTxTime(formatLocalDateTime());
    setEditingTxId(null);
  };

  const handleSaveTreatment = async (e) => {
    e.preventDefault();
    if (!txName.trim()) {
      showToast(
        isZh
          ? txCategory === 'med'
            ? '請選擇或輸入藥品名稱'
            : '請選擇或輸入處置方式'
          : 'Please select or enter treatment name',
        'error'
      );
      return;
    }
    setSavingTx(true);
    try {
      const ts = showTxTime && txTime ? new Date(txTime).getTime() : editingTxId ? new Date(txTime).getTime() : Date.now();
      const payload = {
        username: appUser,
        timestamp: Number.isNaN(ts) ? Date.now() : ts,
        category: txCategory,
        name: txName.trim(),
        form: txCategory === 'med' ? txForm : (isZh ? '物理／照護處置' : 'Non-drug Care'),
        bodyPart: txPart.trim() || (isZh ? '患部局部' : 'Affected Spot'),
        feeling: txFeeling,
        note: txNote.trim()
      };
      if (editingTxId) {
        await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'ad_treatments', editingTxId), payload);
        setTreatmentLogs((prev) =>
          prev.map((item) => (item.id === editingTxId ? { id: editingTxId, ...payload } : item)).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
        );
        showToast(isZh ? '用藥與處置紀錄已更新！' : 'Treatment updated!');
      } else {
        const docRef = await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'ad_treatments'), payload);
        setTreatmentLogs((prev) => [{ id: docRef.id, ...payload }, ...prev].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)));
        addExp(5);
        showToast(isZh ? '✨ 已記錄這次用藥／處置！' : '✨ Saved!');
      }
      resetTxForm();
    } catch (err) {
      showToast(isZh ? '儲存失敗，請重試' : 'Failed to save', 'error');
    }
    setSavingTx(false);
  };

  const handleEditTx = (item) => {
    setEditingTxId(item.id);
    setTxCategory(item.category || 'med');
    setTxName(item.name || '');
    setTxForm(item.form || (isZh ? '藥膏' : 'Ointment'));
    setTxPart(item.bodyPart || '');
    setTxFeeling(item.feeling || 'slightly_better');
    setTxNote(item.note || '');
    setTxTime(formatLocalDateTime(item.timestamp || Date.now()));
    setShowTxTime(Boolean(item.note));
    setSubTab('meds');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const confirmDelete = async () => {
    if (!deleteTarget?.item?.id) return;
    setIsDeleting(true);
    try {
      const colName = deleteTarget.type === 'scorad' ? 'ad_poscorad' : 'ad_treatments';
      await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', colName, deleteTarget.item.id));
      if (deleteTarget.type === 'scorad') {
        setScoradLogs((prev) => prev.filter((x) => x.id !== deleteTarget.item.id));
      } else {
        setTreatmentLogs((prev) => prev.filter((x) => x.id !== deleteTarget.item.id));
        if (editingTxId === deleteTarget.item.id) resetTxForm();
      }
      setDeleteTarget(null);
      showToast(isZh ? '已刪除紀錄' : 'Record deleted');
    } catch (e) {
      showToast(isZh ? '刪除失敗，請重試' : 'Delete failed', 'error');
    }
    setIsDeleting(false);
  };

  // Po-SCORAD 折線趨勢圖資料
  const scoradTrendData = [...scoradLogs]
    .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))
    .slice(-12)
    .map((item) => {
      const d = new Date(item.timestamp || Date.now());
      return {
        date: `${d.getMonth() + 1}/${d.getDate()}`,
        score: item.totalScore ?? 0
      };
    });

  // 統計近期 14 天內使用類固醇天數（溫和提醒用）
  const steroidDaysRecent = new Set(
    treatmentLogs
      .filter((tx) => tx.category === 'med' && /類固醇|steroid/i.test(tx.name || '') && Date.now() - (tx.timestamp || 0) <= 14 * 86400000)
      .map((tx) => new Date(tx.timestamp).toISOString().slice(0, 10))
  ).size;

  // 統計最常帶來「明顯／稍微改善」的處置方式（前三名）
  const topHelpfulTreatments = Object.values(
    treatmentLogs
      .filter((tx) => tx.feeling === 'much_better' || tx.feeling === 'slightly_better')
      .reduce((acc, tx) => {
        const key = tx.name;
        if (!acc[key]) acc[key] = { name: key, count: 0 };
        acc[key].count += 1;
        return acc;
      }, {})
  )
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);

  const filteredTx = treatmentLogs.filter((tx) => (txFilter === 'all' ? true : tx.category === txFilter));

  const getFeelingObj = (val) => FEELING_OPTIONS.find((f) => f.val === val) || FEELING_OPTIONS[1];

  const zoneFill = (zid) => {
    if (selectedZones.includes(zid)) return '#f43f5e';
    return darkMode ? '#1e3a5f' : '#e2e8f0';
  };
  const zoneStroke = (zid) => {
    if (selectedZones.includes(zid)) return '#be123c';
    return darkMode ? '#64748b' : '#94a3b8';
  };

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 space-y-5 relative">
      {/* 刪除確認彈窗 */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-sm p-6 shadow-2xl border border-rose-100 text-center animate-[fadeIn_0.2s_ease-out]">
            <h3 className="text-lg font-extrabold text-slate-900">
              {isZh ? '確認刪除此筆紀錄？' : 'Delete this record?'}
            </h3>
            <p className="text-xs text-slate-500 mt-2 mb-5">
              {deleteTarget.type === 'scorad'
                ? `Po-SCORAD: ${deleteTarget.item.totalScore} / 103`
                : `${deleteTarget.item.name} (${deleteTarget.item.bodyPart || '-'})`}
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={confirmDelete}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl shadow-sm transition"
              >
                {isDeleting ? '...' : (isZh ? '刪除' : 'Delete')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 頁首標題卡 */}
      <div className="bg-white rounded-3xl p-4 shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            setActiveTab('atopic');
            setView('dashboard');
          }}
          className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition shrink-0"
        >
          <ChevronLeft size={22} />
        </button>
        <div className="w-10 h-10 rounded-2xl bg-violet-50 text-violet-600 ring-1 ring-violet-100 flex items-center justify-center shrink-0">
          <Pill size={21} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-extrabold text-slate-900 leading-tight truncate">{ui.title}</h2>
          <p className="text-xs text-slate-500 mt-0.5 truncate">{t('tab_atopic')}</p>
        </div>
      </div>

      {/* 兩格極簡切換：Po-SCORAD 自評 / 用藥與處置 */}
      <div className="grid grid-cols-2 gap-1.5 bg-slate-200/70 p-1.5 rounded-2xl">
        <button
          type="button"
          onClick={() => setSubTab('scorad')}
          className={`py-2.5 rounded-xl text-sm font-extrabold flex items-center justify-center gap-1.5 transition ${
            subTab === 'scorad' ? 'bg-white text-violet-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Activity size={16} />
          <span>{ui.tabScorad}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('meds')}
          className={`py-2.5 rounded-xl text-sm font-extrabold flex items-center justify-center gap-1.5 transition ${
            subTab === 'meds' ? 'bg-white text-teal-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Pill size={16} />
          <span>{ui.tabMeds}</span>
        </button>
      </div>

      {/* ================= 分頁 1：Po-SCORAD 自評 ================= */}
      {subTab === 'scorad' && (
        <div className="space-y-5 animate-[fadeIn_0.25s_ease-out]">
          {/* 即時 Po-SCORAD 分數儀表卡（對齊初審說明書色條分級） */}
          <div className="bg-white p-5 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <span className={`text-3xl sm:text-4xl font-black ${liveSeverity.text}`}>{totalScorad}</span>
                <span className="text-sm font-bold text-slate-400">/ 103</span>
                <span className={`text-xs font-extrabold px-2.5 py-1 rounded-full border ${liveSeverity.badge}`}>
                  {liveSeverity.label}
                </span>
              </div>
              <div className="text-[11px] font-bold text-slate-500 text-right">
                {isZh ? `面積 ${areaA}% · 外觀 ${intensityB}/18 · 主觀 ${subjectiveC}/20` : `A:${areaA}% · B:${intensityB}/18 · C:${subjectiveC}/20`}
              </div>
            </div>

            {/* 三段式色條＋動態指針 */}
            <div className="relative pt-3">
              <div
                className="absolute top-0 -translate-x-1/2 text-rose-500 text-xs font-black transition-all duration-200"
                style={{ left: `${gaugeLeftPct}%` }}
              >
                ▼
              </div>
              <div className="grid grid-cols-12 h-3 rounded-full overflow-hidden">
                <div className="col-span-3 bg-emerald-400" />
                <div className="col-span-3 bg-amber-400" />
                <div className="col-span-6 bg-rose-500" />
              </div>
              <div className="grid grid-cols-12 text-[11px] font-bold text-slate-500 mt-1 text-center">
                <span className="col-span-3 text-emerald-600">0–24 {isZh ? '輕度' : 'Mild'}</span>
                <span className="col-span-3 text-amber-600">25–50 {isZh ? '中度' : 'Mod'}</span>
                <span className="col-span-6 text-rose-600">&gt;50 {isZh ? '重度' : 'Severe'}</span>
              </div>
            </div>
          </div>

          {/* 步驟 1：互動人體圖（正反面並排，點一下即標記患部） */}
          <div className="bg-white p-5 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                1. {isZh ? '點擊人體圖標記患部（面積 A）' : 'Tap Affected Body Areas (Area A)'}
              </h3>
              <div className="flex items-center gap-2">
                {((profile?.adFrequentAreas || []).length > 0 || (profile?.adFrequentAreasCustom || '').trim()) && (
                  <button
                    type="button"
                    onClick={() => {
                      const mapped = mapFrequentAreasToZones();
                      if (mapped.length > 0) {
                        setSelectedZones((prev) => Array.from(new Set([...prev, ...mapped])));
                        showToast(isZh ? '✨ 已在人體圖標記您的常發作部位！' : '✨ Marked your frequent areas on the body map!');
                      } else {
                        showToast(isZh ? '請直接點擊人體圖標記患部' : 'Please tap the body map directly');
                      }
                    }}
                    className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition active:scale-95"
                  >
                    ✨ {isZh ? '帶入常發部位' : 'Load Frequent'}
                  </button>
                )}
                {selectedZones.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedZones([])}
                    className="text-xs font-bold text-slate-400 hover:text-rose-600 transition"
                  >
                    {isZh ? '清除重選' : 'Clear'}
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:gap-5 items-center justify-items-center py-1">
              {/* 正面 SVG */}
              <div className="flex flex-col items-center w-full">
                <span className="text-xs font-extrabold text-slate-500 mb-1.5">{isZh ? '正面' : 'Front'}</span>
                <svg viewBox="0 0 180 290" className="w-40 sm:w-44 h-auto select-none">
                  {/* 頭／臉 */}
                  <circle
                    cx="90" cy="30" r="21"
                    fill={zoneFill('head_f')} stroke={zoneStroke('head_f')} strokeWidth="2.5"
                    className="cursor-pointer transition-colors hover:opacity-85"
                    onClick={() => toggleZone('head_f')}
                  />
                  {/* 胸腹 */}
                  <rect
                    x="60" y="57" width="60" height="84" rx="14"
                    fill={zoneFill('trunk_f')} stroke={zoneStroke('trunk_f')} strokeWidth="2.5"
                    className="cursor-pointer transition-colors hover:opacity-85"
                    onClick={() => toggleZone('trunk_f')}
                  />
                  {/* 右手臂（圖左） */}
                  <rect
                    x="28" y="60" width="24" height="90" rx="12"
                    fill={zoneFill('rarm_f')} stroke={zoneStroke('rarm_f')} strokeWidth="2.5"
                    className="cursor-pointer transition-colors hover:opacity-85"
                    onClick={() => toggleZone('rarm_f')}
                  />
                  {/* 左手臂（圖右） */}
                  <rect
                    x="128" y="60" width="24" height="90" rx="12"
                    fill={zoneFill('larm_f')} stroke={zoneStroke('larm_f')} strokeWidth="2.5"
                    className="cursor-pointer transition-colors hover:opacity-85"
                    onClick={() => toggleZone('larm_f')}
                  />
                  {/* 鼠蹊部 */}
                  <rect
                    x="74" y="145" width="32" height="16" rx="7"
                    fill={zoneFill('groin')} stroke={zoneStroke('groin')} strokeWidth="2"
                    className="cursor-pointer transition-colors hover:opacity-85"
                    onClick={() => toggleZone('groin')}
                  />
                  {/* 右腿（圖左） */}
                  <rect
                    x="59" y="166" width="27" height="108" rx="13"
                    fill={zoneFill('rleg_f')} stroke={zoneStroke('rleg_f')} strokeWidth="2.5"
                    className="cursor-pointer transition-colors hover:opacity-85"
                    onClick={() => toggleZone('rleg_f')}
                  />
                  {/* 左腿（圖右） */}
                  <rect
                    x="94" y="166" width="27" height="108" rx="13"
                    fill={zoneFill('lleg_f')} stroke={zoneStroke('lleg_f')} strokeWidth="2.5"
                    className="cursor-pointer transition-colors hover:opacity-85"
                    onClick={() => toggleZone('lleg_f')}
                  />
                </svg>
              </div>

              {/* 背面 SVG */}
              <div className="flex flex-col items-center w-full">
                <span className="text-xs font-extrabold text-slate-500 mb-1.5">{isZh ? '背面' : 'Back'}</span>
                <svg viewBox="0 0 180 290" className="w-40 sm:w-44 h-auto select-none">
                  {/* 後腦／後頸 */}
                  <circle
                    cx="90" cy="30" r="21"
                    fill={zoneFill('head_b')} stroke={zoneStroke('head_b')} strokeWidth="2.5"
                    className="cursor-pointer transition-colors hover:opacity-85"
                    onClick={() => toggleZone('head_b')}
                  />
                  {/* 背部／臀部 */}
                  <rect
                    x="60" y="57" width="60" height="98" rx="14"
                    fill={zoneFill('trunk_b')} stroke={zoneStroke('trunk_b')} strokeWidth="2.5"
                    className="cursor-pointer transition-colors hover:opacity-85"
                    onClick={() => toggleZone('trunk_b')}
                  />
                  {/* 左手臂後（圖左） */}
                  <rect
                    x="28" y="60" width="24" height="90" rx="12"
                    fill={zoneFill('larm_b')} stroke={zoneStroke('larm_b')} strokeWidth="2.5"
                    className="cursor-pointer transition-colors hover:opacity-85"
                    onClick={() => toggleZone('larm_b')}
                  />
                  {/* 右手臂後（圖右） */}
                  <rect
                    x="128" y="60" width="24" height="90" rx="12"
                    fill={zoneFill('rarm_b')} stroke={zoneStroke('rarm_b')} strokeWidth="2.5"
                    className="cursor-pointer transition-colors hover:opacity-85"
                    onClick={() => toggleZone('rarm_b')}
                  />
                  {/* 左腿後／膝窩（圖左） */}
                  <rect
                    x="59" y="162" width="27" height="112" rx="13"
                    fill={zoneFill('lleg_b')} stroke={zoneStroke('lleg_b')} strokeWidth="2.5"
                    className="cursor-pointer transition-colors hover:opacity-85"
                    onClick={() => toggleZone('lleg_b')}
                  />
                  {/* 右腿後／膝窩（圖右） */}
                  <rect
                    x="94" y="162" width="27" height="112" rx="13"
                    fill={zoneFill('rleg_b')} stroke={zoneStroke('rleg_b')} strokeWidth="2.5"
                    className="cursor-pointer transition-colors hover:opacity-85"
                    onClick={() => toggleZone('rleg_b')}
                  />
                </svg>
              </div>
            </div>

            {selectedZones.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {selectedZones.map((zid) => {
                  const z = BODY_ZONES.find((item) => item.id === zid);
                  return z ? (
                    <span
                      key={zid}
                      onClick={() => toggleZone(zid)}
                      className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 cursor-pointer hover:bg-rose-100"
                    >
                      {z.name} ({z.pct}%) ×
                    </span>
                  ) : null;
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-400 text-center">
                {isZh ? '點選上方身體部位即可標記（變紅色代表患部）' : 'Tap any body region above to mark affected areas'}
              </p>
            )}
          </div>

          {/* 步驟 2：外觀症狀強度（6 項 0–3 輕巧橫排） */}
          <div className="bg-white p-5 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-3">
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
              2. {isZh ? '皮膚外觀嚴重度（症狀 B）' : 'Skin Signs Intensity (Signs B)'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {SIGN_ITEMS.map((si) => (
                <div key={si.key} className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-slate-50/80 border border-slate-100">
                  <span className="text-xs sm:text-sm font-bold text-slate-700 pl-1">{si.label}</span>
                  <div className="flex gap-1">
                    {[0, 1, 2, 3].map((lvl) => {
                      const active = signs[si.key] === lvl;
                      const activeStyle =
                        lvl === 0
                          ? 'bg-emerald-500 text-white'
                          : lvl === 1
                          ? 'bg-amber-400 text-white'
                          : lvl === 2
                          ? 'bg-orange-500 text-white'
                          : 'bg-rose-600 text-white';
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setSigns((prev) => ({ ...prev, [si.key]: lvl }))}
                          className={`w-8 h-8 rounded-xl text-xs font-extrabold transition ${
                            active ? `${activeStyle} shadow-sm` : 'bg-white text-slate-500 border border-slate-200'
                          }`}
                        >
                          {SIGN_LEVELS[lvl]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 步驟 3：近 3 天主觀感受（2 條滑桿）＋儲存按鈕 */}
          <div className="bg-white p-5 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-4">
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
              3. {isZh ? '過去 3 天主觀感受（主觀 C）' : 'Past 3 Days Subjective (C)'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-3.5 rounded-2xl bg-rose-50/60 border border-rose-100 space-y-1.5">
                <div className="flex justify-between text-xs font-extrabold text-rose-700">
                  <span>🔴 {isZh ? '搔癢程度 (0–10)' : 'Itchiness (0–10)'}</span>
                  <span className="text-base">{itchC}</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="10"
                  value={itchC}
                  onChange={(e) => setItchC(Number(e.target.value))}
                  className="w-full accent-rose-600"
                />
              </div>
              <div className="p-3.5 rounded-2xl bg-indigo-50/60 border border-indigo-100 space-y-1.5">
                <div className="flex justify-between text-xs font-extrabold text-indigo-700">
                  <span>🌙 {isZh ? '睡眠受影響程度 (0–10)' : 'Sleep Loss (0–10)'}</span>
                  <span className="text-base">{sleepC}</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="10"
                  value={sleepC}
                  onChange={(e) => setSleepC(Number(e.target.value))}
                  className="w-full accent-indigo-600"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={savingScorad}
              onClick={handleSaveScorad}
              className="w-full py-3.5 bg-violet-600 hover:bg-violet-700 text-white font-extrabold rounded-2xl shadow-md transition active:scale-[0.98] disabled:opacity-50"
            >
              {savingScorad ? '...' : (isZh ? `儲存此次 Po-SCORAD 自評（${totalScorad} 分）` : `Save Po-SCORAD (${totalScorad})`)}
            </button>
          </div>

          {/* 歷次 Po-SCORAD 變化趨勢與紀錄 */}
          <div className="bg-white p-5 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-4">
            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Clock size={18} className="text-violet-600" />
              {isZh ? 'Po-SCORAD 病況變化趨勢' : 'Po-SCORAD History & Trend'}
              <span className="text-xs font-bold bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">
                {scoradLogs.length}
              </span>
            </h3>

            {scoradTrendData.length >= 2 && (
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={scoradTrendData} margin={{ top: 10, right: 12, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 103]} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgb(0 0 0 / 0.1)' }} />
                    <ReferenceLine y={25} stroke="#f59e0b" strokeDasharray="3 3" />
                    <ReferenceLine y={50} stroke="#f43f5e" strokeDasharray="3 3" />
                    <Line type="monotone" dataKey="score" name="Po-SCORAD" stroke="#7c3aed" strokeWidth={3} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}

            {loadingData ? (
              <div className="py-6 text-center text-sm text-slate-400 font-bold animate-pulse">Loading...</div>
            ) : scoradLogs.length === 0 ? (
              <div className="py-6 text-center text-xs sm:text-sm font-semibold text-slate-400 bg-slate-50/70 rounded-2xl border border-dashed border-slate-200">
                {isZh ? '尚無 Po-SCORAD 自評紀錄，完成上方 3 步驟即可開始追蹤病況變化。' : 'No Po-SCORAD records yet.'}
              </div>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {scoradLogs.map((sc) => {
                  const sev = getSeverityInfo(sc.totalScore ?? 0);
                  return (
                    <div key={sc.id} className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-100 flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`text-lg font-black ${sev.text}`}>{sc.totalScore} / 103</span>
                          <span className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full border ${sev.badge}`}>{sev.label}</span>
                          <span className="text-[11px] font-bold text-slate-400">
                            {new Date(sc.timestamp).toLocaleString(isZh ? 'zh-TW' : 'en-US', {
                              month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
                            })}
                          </span>
                        </div>
                        <div className="text-xs text-slate-600 mt-1 truncate">
                          {isZh ? `面積 ${sc.areaA}% · 癢 ${sc.itchC}/10 · 睡 ${sc.sleepC}/10` : `Area ${sc.areaA}% · Itch ${sc.itchC} · Sleep ${sc.sleepC}`}
                          {Array.isArray(sc.zoneNames) && sc.zoneNames.length > 0 ? ` · ${sc.zoneNames.slice(0, 3).join('、')}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            handleSendToLine(
                              `📊 異起舒膚｜DermaCare Po-SCORAD 自評紀錄\n分數：${sc.totalScore} / 103（${sev.label}）\n患部面積：${sc.areaA}%（${(sc.zoneNames || []).join('、') || '-'}）\n近 3 天搔癢 ${sc.itchC}/10｜睡眠影響 ${sc.sleepC}/10`
                            )
                          }
                          className="p-1.5 rounded-lg bg-[#06C755]/10 text-[#059669] hover:bg-[#06C755] hover:text-white transition"
                          title="LINE"
                        >
                          <Share2 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ type: 'scorad', item: sc })}
                          className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-400 hover:text-rose-600 transition"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="p-3 rounded-2xl bg-slate-50/80 border border-slate-200/80 text-xs text-slate-500 flex items-start gap-2">
              <AlertCircle size={15} className="text-slate-400 shrink-0 mt-0.5" />
              <span>{ui.disclaimer}</span>
            </div>
          </div>
        </div>
      )}

      {/* ================= 分頁 2：用藥與非藥物處置追蹤 ================= */}
      {subTab === 'meds' && (
        <div className="space-y-5 animate-[fadeIn_0.25s_ease-out]">
          {/* 類固醇連續使用溫和提醒（若近期 >= 7 天） */}
          {steroidDaysRecent >= 7 && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
              <AlertTriangle size={17} className="text-amber-600 shrink-0 mt-0.5" />
              <span>
                {isZh
                  ? `溫和提醒：近兩週已有 ${steroidDaysRecent} 天記錄使用類固醇相關藥品，請依皮膚科醫師指示療程擦藥，回診時可一起給醫師檢視紀錄。`
                  : `Gentle Reminder: Steroid use logged on ${steroidDaysRecent} days in the past 2 weeks. Please follow your dermatologist’s guidance.`}
              </span>
            </div>
          )}

          {/* 極簡快速登錄卡片 */}
          <form onSubmit={handleSaveTreatment} className="bg-white p-5 sm:p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-4">
            {editingTxId && (
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-teal-50 text-teal-800 text-xs font-extrabold">
                <span>✏️ {isZh ? '正在編輯紀錄' : 'Editing entry'}</span>
                <button type="button" onClick={resetTxForm} className="underline">{t('cancel')}</button>
              </div>
            )}

            {/* 類型二選一：用藥 vs 非藥物處置 */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setTxCategory('med');
                  setTxName('');
                }}
                className={`py-2.5 rounded-xl font-extrabold text-sm border transition ${
                  txCategory === 'med'
                    ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                    : 'bg-slate-50 text-slate-600 border-slate-200'
                }`}
              >
                💊 {isZh ? '用藥紀錄' : 'Medication'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTxCategory('care');
                  setTxName('');
                }}
                className={`py-2.5 rounded-xl font-extrabold text-sm border transition ${
                  txCategory === 'care'
                    ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                    : 'bg-slate-50 text-slate-600 border-slate-200'
                }`}
              >
                🧊 {isZh ? '非藥物處置' : 'Non-Drug Relief'}
              </button>
            </div>

            {/* 藥品或處置名稱 + 4 顆常用鍵 */}
            <div className="space-y-2">
              <label className="block text-sm font-extrabold text-slate-800">
                {txCategory === 'med' ? (isZh ? '藥品名稱' : 'Medication Name') : (isZh ? '處置方式' : 'Relief Method')}
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={txName}
                  onChange={(e) => setTxName(e.target.value)}
                  placeholder={
                    txCategory === 'med'
                      ? isZh ? '例如：類固醇藥膏、保濕乳液...' : 'e.g. Steroid cream, Moisturizer...'
                      : isZh ? '例如：冰敷、溫涼水清洗、濕敷...' : 'e.g. Ice pack, Cool rinse...'
                  }
                  className="flex-1 bg-slate-50/80 focus:bg-white border border-slate-200 p-3 rounded-xl text-sm outline-none focus:ring-2 focus:ring-teal-400"
                />
                <MicButton onResult={(txt) => setTxName((p) => (p ? `${p} ${txt}` : txt))} />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(txCategory === 'med' ? MED_PRESETS : CARE_PRESETS).map((preset) => {
                  const clean = preset.replace(/^[^\s]+\s/, '');
                  const val = txCategory === 'med' ? preset : clean;
                  const active = txName === val;
                  const isMine = txCategory === 'med' && savedProfileMeds.includes(preset);
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setTxName(val)}
                      className={`text-xs font-bold px-3 py-1.5 rounded-full border transition ${
                        active
                          ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                          : isMine
                          ? 'bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-teal-50'
                      }`}
                    >
                      {isMine ? '⭐ ' : ''}{preset}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 劑型（僅藥物顯示）＋使用部位 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {txCategory === 'med' && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-extrabold text-slate-600">{isZh ? '劑型' : 'Form'}</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {MED_FORMS.map((fm) => (
                      <button
                        key={fm}
                        type="button"
                        onClick={() => setTxForm(fm)}
                        className={`py-2 rounded-xl text-xs font-bold border transition ${
                          txForm === fm
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-slate-50 text-slate-600 border-slate-200'
                        }`}
                      >
                        {fm}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className={`space-y-1.5 ${txCategory === 'care' ? 'sm:col-span-2' : ''}`}>
                <label className="block text-xs font-extrabold text-slate-600">{isZh ? '使用部位' : 'Body Area'}</label>
                <div className="flex flex-wrap gap-1.5">
                  {PART_QUICK.map((pt) => (
                    <button
                      key={pt}
                      type="button"
                      onClick={() => setTxPart(pt)}
                      className={`text-xs font-bold px-2.5 py-1.5 rounded-xl border transition ${
                        txPart === pt
                          ? 'bg-slate-800 text-white border-slate-800'
                          : 'bg-slate-50 text-slate-600 border-slate-200'
                      }`}
                    >
                      {pt}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 使用後感受／後續變化（4 顆表情鍵） */}
            <div className="space-y-2">
              <label className="block text-sm font-extrabold text-slate-800">
                {isZh ? '使用後感受／後續變化' : 'Relief & Feedback'}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {FEELING_OPTIONS.map((fo) => {
                  const active = txFeeling === fo.val;
                  return (
                    <button
                      key={fo.val}
                      type="button"
                      onClick={() => setTxFeeling(fo.val)}
                      className={`py-2.5 px-2 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-1 transition ${
                        active
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-emerald-50'
                      }`}
                    >
                      <span>{fo.icon}</span>
                      <span>{fo.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 選填折疊：調整時間與備註 */}
            <div>
              <button
                type="button"
                onClick={() => setShowTxTime((v) => !v)}
                className="text-xs font-bold text-slate-500 hover:text-teal-600 transition"
              >
                {showTxTime ? '▾ ' : '▸ '}{isZh ? '調整時間或補充備註' : 'Adjust time or add note'}
              </button>
              {showTxTime && (
                <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/70">
                  <input
                    type="datetime-local"
                    value={txTime}
                    onChange={(e) => setTxTime(e.target.value)}
                    className="w-full bg-white border border-slate-200 px-3 py-2 rounded-xl text-xs outline-none focus:ring-2 focus:ring-teal-400"
                  />
                  <input
                    type="text"
                    value={txNote}
                    onChange={(e) => setTxNote(e.target.value)}
                    placeholder={isZh ? '例如：約 1 小時後有稍微改善' : 'e.g. Felt calmer after 1 hour'}
                    className="w-full bg-white border border-slate-200 px-3 py-2 rounded-xl text-xs outline-none focus:ring-2 focus:ring-teal-400"
                  />
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={savingTx}
              className="w-full py-3.5 bg-teal-600 hover:bg-teal-700 text-white font-extrabold rounded-2xl shadow-md transition active:scale-[0.98] disabled:opacity-50"
            >
              {savingTx ? '...' : editingTxId ? (isZh ? '更新這筆紀錄' : 'Update Entry') : (isZh ? '儲存用藥／處置紀錄' : 'Save Treatment')}
            </button>
          </form>

          {/* 有效舒緩統計小條（若有改善紀錄才顯示） */}
          {topHelpfulTreatments.length > 0 && (
            <div className="bg-white p-4 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold text-emerald-700">✨ {isZh ? '對自己最有幫助的處置：' : 'Most Helpful:'}</span>
              {topHelpfulTreatments.map((h, i) => (
                <span key={i} className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {h.name} × {h.count}
                </span>
              ))}
            </div>
          )}

          {/* 用藥與處置歷史時間軸 */}
          <div className="bg-white p-5 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
              <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-1.5">
                <Clock size={18} className="text-teal-600" />
                {isZh ? '用藥與處置紀錄' : 'Treatment History'}
                <span className="text-xs font-bold bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">
                  {treatmentLogs.length}
                </span>
              </h3>
              <div className="flex gap-1 bg-slate-100 p-1 rounded-xl">
                {[
                  { id: 'all', label: isZh ? '全部' : 'All' },
                  { id: 'med', label: isZh ? '藥物' : 'Meds' },
                  { id: 'care', label: isZh ? '非藥物' : 'Care' }
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setTxFilter(f.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                      txFilter === f.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {loadingData ? (
              <div className="py-6 text-center text-sm text-slate-400 font-bold animate-pulse">Loading...</div>
            ) : filteredTx.length === 0 ? (
              <div className="py-8 px-4 text-center text-sm font-semibold text-slate-400 bg-slate-50/70 rounded-2xl border border-dashed border-slate-200">
                {isZh ? '還沒有用藥或冰敷保濕紀錄，從上方點一下就能快速記下來！' : 'No treatment logs yet.'}
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {filteredTx.map((tx) => {
                  const fl = getFeelingObj(tx.feeling);
                  return (
                    <div key={tx.id} className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-100 flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full border ${
                            tx.category === 'med'
                              ? 'bg-teal-50 text-teal-700 border-teal-200'
                              : 'bg-sky-50 text-sky-700 border-sky-200'
                          }`}>
                            {tx.category === 'med' ? `💊 ${tx.form || (isZh ? '藥物' : 'Med')}` : `🧊 ${isZh ? '非藥物' : 'Care'}`}
                          </span>
                          <span className="font-bold text-slate-400">
                            {new Date(tx.timestamp).toLocaleString(isZh ? 'zh-TW' : 'en-US', {
                              month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
                            })}
                          </span>
                        </div>
                        <div className="font-extrabold text-sm sm:text-base text-slate-900 break-words">
                          {tx.name}
                          {tx.bodyPart && <span className="text-xs font-bold text-slate-500 ml-2">📍 {tx.bodyPart}</span>}
                        </div>
                        <div className="text-xs font-bold text-emerald-700">
                          {fl.icon} {fl.label}{tx.note ? ` · ${tx.note}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleEditTx(tx)}
                          className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-400 hover:text-teal-600 transition"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ type: 'tx', item: tx })}
                          className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-400 hover:text-rose-600 transition"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="p-3 rounded-2xl bg-slate-50/80 border border-slate-200/80 text-xs text-slate-500 flex items-start gap-2">
              <AlertCircle size={15} className="text-slate-400 shrink-0 mt-0.5" />
              <span>{ui.disclaimer}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* 🎮 異位性皮膚炎專屬模組 4：遊戲化記錄與親子任務（親子任務＋癢癢大掃除 AR＋癢癢跑酷＋獎勵兌換區） */
const ADF4GamificationView = () => {
  const {
    baseUser, appUser, db, appId, lang, t, darkMode,
    setView, setActiveTab, showToast, addExp, handleSendToLine
  } = useAppContext();

  const isZh = lang.startsWith('zh');
  const getTodayKey = () => {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const todayKey = getTodayKey();

  const DEFAULT_QUESTS = [
    {
      id: 'q_lotion',
      icon: '🧴',
      title: isZh ? '洗完澡 3 分鐘內和爸媽一起擦保濕乳液' : 'Apply moisturizer together within 3 min after bath',
      points: 20,
      autoKey: null
    },
    {
      id: 'q_flare',
      icon: '📸',
      title: isZh ? '檢查今天皮膚狀況並記錄「發作快照」' : 'Check skin & log a Flare Snapshot today',
      points: 20,
      autoKey: 'flare'
    },
    {
      id: 'q_footprint',
      icon: '🧭',
      title: isZh ? '和爸媽一起記下今天的行程與飲食足跡' : 'Log today’s places & meals with parents',
      points: 15,
      autoKey: 'footprint'
    },
    {
      id: 'q_breath',
      icon: '🌬️',
      title: isZh ? '睡前癢癢不抓抓：一起深呼吸冷靜 1 分鐘' : 'No-scratch bedtime calm breathing (1 min)',
      points: 15,
      autoKey: null
    },
    {
      id: 'q_room',
      icon: '🏠',
      title: isZh ? '一起檢查房間溫濕度、拍拍枕頭保持乾爽' : 'Check room temp/humidity & tidy bedding together',
      points: 10,
      autoKey: null
    }
  ];

  const DEFAULT_REWARDS = [
    {
      id: 'rw_sticker',
      icon: '⭐',
      title: isZh ? '舒膚小勇士獎勵貼紙／繪本 1 本' : 'Skin Hero Sticker Pack / Storybook',
      desc: isZh ? '親子閱讀或獎勵貼紙收集冊' : 'Fun storybook or reward stickers',
      cost: 50
    },
    {
      id: 'rw_icepack',
      icon: '🧊',
      title: isZh ? '涼感舒緩冰敷貼／凝膠包' : 'Cooling Soothing Gel Pack',
      desc: isZh ? '半夜突發搔癢時的物理止癢好幫手' : 'Physical cooling relief for sudden itch',
      cost: 80
    },
    {
      id: 'rw_picnic',
      icon: '🎲',
      title: isZh ? '親子桌遊／週末小出遊兌換券' : 'Family Board Game / Outing Coupon',
      desc: isZh ? '和爸媽一起享受專屬親子放鬆時光' : 'Quality relaxing parent-child time',
      cost: 100
    },
    {
      id: 'rw_lotion',
      icon: '🧴',
      title: isZh ? '溫和無香料保濕乳液補充瓶' : 'Fragrance-Free Moisturizing Lotion',
      desc: isZh ? '異膚日常修護必備的舒緩保濕照護用品' : 'Daily gentle skin barrier care supply',
      cost: 120
    },
    {
      id: 'rw_pajama',
      icon: '👕',
      title: isZh ? '親膚純棉透氣睡衣兌換券' : '100% Cotton Breathable Pajamas',
      desc: isZh ? '減少夜間衣物摩擦與悶熱誘發搔癢' : 'Reduces friction & heat during sleep',
      cost: 220
    }
  ];

  const ui = {
    title: t('ad_m4_title'),
    tabQuests: isZh ? '親子任務' : 'Quests',
    tabAR: isZh ? '癢癢大掃除 AR' : 'Itch AR',
    tabParkour: isZh ? '癢癢跑酷' : 'Parkour',
    tabRewards: isZh ? '獎勵兌換區' : 'Rewards',
    pointsLabel: isZh ? '目前舒膚點數' : 'Care Points',
    streakLabel: isZh ? '連續打卡' : 'Streak',
    todayProgress: isZh ? '今日親子任務進度' : 'Today’s Quest Progress'
  };

  const [subTab, setSubTab] = useState('quests'); // 'quests' | 'ar_clean' | 'parkour' | 'rewards'
  const [gData, setGData] = useState({
    points: 60,
    totalEarned: 60,
    streak: 1,
    lastActiveDate: todayKey,
    completedByDate: {},
    customQuests: [],
    customRewards: [],
    redeemedHistory: [],
    bestArScore: 0,
    bestParkourScore: 0
  });
  const [loadingG, setLoadingG] = useState(false);
  const [todaySignals, setTodaySignals] = useState({ flare: false, footprint: false });

  // 家長自訂任務表單
  const [newQuestTitle, setNewQuestTitle] = useState('');
  const [newQuestPts, setNewQuestPts] = useState(15);

  // 家長自訂獎勵表單
  const [newRewardTitle, setNewRewardTitle] = useState('');
  const [newRewardCost, setNewRewardCost] = useState(80);
  const [newRewardIcon, setNewRewardIcon] = useState('🎁');

  // ================= 癢癢大掃除 AR 遊戲狀態 =================
  const [arState, setArState] = useState('idle'); // 'idle' | 'playing' | 'finished'
  const [arUseCamera, setArUseCamera] = useState(false);
  const [arTimeLeft, setArTimeLeft] = useState(30);
  const [arScore, setArScore] = useState(0);
  const [arCombo, setArCombo] = useState(0);
  const [arCleaned, setArCleaned] = useState(0);
  const [arEarnedPts, setArEarnedPts] = useState(0);
  const [arTargets, setArTargets] = useState([]);
  const [arBursts, setArBursts] = useState([]);
  const [arFlash, setArFlash] = useState(false);
  const arVideoRef = useRef(null);
  const arStreamRef = useRef(null);
  const arScoreRef = useRef(0);

  // ================= 癢癢跑酷 Canvas 遊戲狀態 =================
  const [pkState, setPkState] = useState('idle'); // 'idle' | 'playing' | 'gameover'
  const [pkScore, setPkScore] = useState(0);
  const [pkShield, setPkShield] = useState(false);
  const [pkEarnedPts, setPkEarnedPts] = useState(0);
  const pkCanvasRef = useRef(null);
  const pkLoopRef = useRef(null);
  const pkEngineRef = useRef(null);

  // 載入雲端遊戲化資料 + 自動感應今日系統紀錄（模組 1 與模組 2）
  useEffect(() => {
    if (!baseUser || !appUser) return;
    let mounted = true;
    setLoadingG(true);
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayStartMs = startOfToday.getTime();

    Promise.all([
      getDoc(doc(db, 'artifacts', appId, 'public', 'data', 'ad_gamification', appUser)),
      getDocs(query(collection(db, 'artifacts', appId, 'public', 'data', 'ad_flares'))).catch(() => ({ docs: [] })),
      getDocs(query(collection(db, 'artifacts', appId, 'public', 'data', 'ad_footprints'))).catch(() => ({ docs: [] }))
    ])
      .then(([gSnap, flareSnap, fpSnap]) => {
        if (!mounted) return;
        if (gSnap.exists()) {
          const d = gSnap.data();
          setGData((prev) => ({
            ...prev,
            ...d,
            completedByDate: d.completedByDate || {},
            customQuests: Array.isArray(d.customQuests) ? d.customQuests : [],
            customRewards: Array.isArray(d.customRewards) ? d.customRewards : [],
            redeemedHistory: Array.isArray(d.redeemedHistory) ? d.redeemedHistory : []
          }));
        }
        const hasTodayFlare = (flareSnap.docs || []).some((docItem) => {
          const item = docItem.data();
          return item.username === appUser && (item.timestamp || 0) >= todayStartMs;
        });
        const hasTodayFp = (fpSnap.docs || []).some((docItem) => {
          const item = docItem.data();
          return item.username === appUser && (item.timestamp || 0) >= todayStartMs;
        });
        setTodaySignals({ flare: hasTodayFlare, footprint: hasTodayFp });
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoadingG(false);
      });
    return () => { mounted = false; };
  }, [baseUser, appUser, db, appId]);

  const persistGData = async (nextData) => {
    setGData(nextData);
    if (!baseUser || !appUser) return;
    try {
      await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'ad_gamification', appUser), nextData, { merge: true });
    } catch (e) {}
  };

  // 計算連續打卡天數
  const computeNextStreak = (curr) => {
    if (curr.lastActiveDate === todayKey) return curr.streak || 1;
    const yesterday = new Date(Date.now() - 86400000);
    const pad = (n) => String(n).padStart(2, '0');
    const yKey = `${yesterday.getFullYear()}-${pad(yesterday.getMonth() + 1)}-${pad(yesterday.getDate())}`;
    if (curr.lastActiveDate === yKey) return (curr.streak || 1) + 1;
    return 1;
  };

  const awardGamePoints = (pts, extraFields = {}) => {
    setGData((prev) => {
      const next = {
        ...prev,
        ...extraFields,
        points: (prev.points || 0) + pts,
        totalEarned: (prev.totalEarned || 0) + pts,
        streak: computeNextStreak(prev),
        lastActiveDate: todayKey
      };
      if (baseUser && appUser) {
        setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'ad_gamification', appUser), next, { merge: true }).catch(() => {});
      }
      return next;
    });
    if (pts > 0) addExp(Math.min(15, Math.max(5, Math.round(pts / 2))));
  };

  // ================= 親子任務操作 =================
  const allQuests = [...DEFAULT_QUESTS, ...(gData.customQuests || [])];
  const todayDoneIds = gData.completedByDate?.[todayKey] || [];

  const handleToggleQuest = (quest) => {
    const alreadyDone = todayDoneIds.includes(quest.id);
    if (alreadyDone) {
      // 取消勾選並退回本次任務點數（不低於 0）
      const nextDone = todayDoneIds.filter((id) => id !== quest.id);
      const nextData = {
        ...gData,
        points: Math.max(0, (gData.points || 0) - quest.points),
        completedByDate: { ...gData.completedByDate, [todayKey]: nextDone }
      };
      persistGData(nextData);
      return;
    }

    const nextDone = [...todayDoneIds, quest.id];
    const nextData = {
      ...gData,
      points: (gData.points || 0) + quest.points,
      totalEarned: (gData.totalEarned || 0) + quest.points,
      streak: computeNextStreak(gData),
      lastActiveDate: todayKey,
      completedByDate: { ...gData.completedByDate, [todayKey]: nextDone }
    };
    persistGData(nextData);
    addExp(5);
    showToast(
      isZh
        ? `🎉 完成親子任務「${quest.title}」，獲得 +${quest.points} 舒膚點數！`
        : `🎉 Quest completed! Earned +${quest.points} points!`
    );
  };

  const handleAddCustomQuest = (e) => {
    e.preventDefault();
    const title = newQuestTitle.trim();
    if (!title) return;
    const pts = Math.max(5, Math.min(100, Number(newQuestPts) || 15));
    const qObj = { id: `cq_${Date.now()}`, icon: '🌟', title, points: pts, autoKey: null };
    const nextData = { ...gData, customQuests: [...(gData.customQuests || []), qObj] };
    persistGData(nextData);
    setNewQuestTitle('');
    showToast(isZh ? '已新增專屬親子任務！' : 'Custom family quest added!');
  };

  const handleDeleteCustomQuest = (qid) => {
    const nextData = {
      ...gData,
      customQuests: (gData.customQuests || []).filter((q) => q.id !== qid)
    };
    persistGData(nextData);
  };

  // ================= 癢癢大掃除 AR 遊戲邏輯 =================
  const stopArCamera = () => {
    if (arStreamRef.current) {
      arStreamRef.current.getTracks().forEach((tr) => tr.stop());
      arStreamRef.current = null;
    }
    setArUseCamera(false);
  };

  const toggleArCamera = async () => {
    if (arUseCamera) {
      stopArCamera();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      arStreamRef.current = stream;
      setArUseCamera(true);
      setTimeout(() => {
        if (arVideoRef.current) arVideoRef.current.srcObject = stream;
      }, 60);
    } catch (e) {
      showToast(isZh ? '無法開啟相機，已自動使用模擬居家 AR 實境！' : 'Camera unavailable; using simulated AR room!', 'error');
      setArUseCamera(false);
    }
  };

  useEffect(() => {
    if (subTab !== 'ar_clean') {
      stopArCamera();
      if (arState === 'playing') setArState('idle');
    }
  }, [subTab]);

  useEffect(() => () => stopArCamera(), []);

  const AR_ITEM_TYPES = [
    { kind: 'bad', icon: '🦠', label: isZh ? '塵蟎' : 'Mite', pts: 10 },
    { kind: 'bad', icon: '👹', label: isZh ? '抓癢怪' : 'Itch Imp', pts: 15 },
    { kind: 'bad', icon: '🥵', label: isZh ? '悶熱汗' : 'Sweat', pts: 10 },
    { kind: 'bad', icon: '🏜️', label: isZh ? '乾燥怪' : 'Dryness', pts: 15 },
    { kind: 'boost', icon: '🧴', label: isZh ? '保濕乳液' : 'Lotion', pts: 25 },
    { kind: 'ice', icon: '🧊', label: isZh ? '冰敷袋' : 'Ice Pack', pts: 20 }
  ];

  const startArGame = () => {
    arScoreRef.current = 0;
    setArScore(0);
    setArCombo(0);
    setArCleaned(0);
    setArEarnedPts(0);
    setArTargets([]);
    setArBursts([]);
    setArTimeLeft(30);
    setArState('playing');
  };

  // AR 倒數計時器
  useEffect(() => {
    if (arState !== 'playing') return;
    const timer = setInterval(() => {
      setArTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setArState('finished');
          const finalScore = arScoreRef.current;
          const ptsWon = finalScore > 0 ? Math.max(10, Math.min(45, Math.round(finalScore / 8))) : 5;
          setArEarnedPts(ptsWon);
          awardGamePoints(ptsWon, { bestArScore: Math.max(gData.bestArScore || 0, finalScore) });
          showToast(
            isZh
              ? `🫧 癢癢大掃除完成！得分 ${finalScore}，獲得 +${ptsWon} 舒膚點數！`
              : `🫧 Cleanup done! Score ${finalScore}, earned +${ptsWon} points!`
          );
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [arState]);

  // AR 怪物生成與移動
  useEffect(() => {
    if (arState !== 'playing') return;
    const spawner = setInterval(() => {
      setArTargets((prev) => {
        const now = Date.now();
        const active = prev.filter((item) => now - item.bornAt < item.ttl);
        if (active.length >= 6) return active;
        const r = Math.random();
        const spec = r < 0.14 ? AR_ITEM_TYPES[4] : r < 0.24 ? AR_ITEM_TYPES[5] : AR_ITEM_TYPES[Math.floor(Math.random() * 4)];
        const newTarget = {
          id: `${now}_${Math.random().toString(36).slice(2, 6)}`,
          ...spec,
          x: 12 + Math.random() * 74,
          y: 16 + Math.random() * 68,
          bornAt: now,
          ttl: spec.kind === 'bad' ? 2800 : 2300
        };
        return [...active, newTarget];
      });
    }, 620);
    return () => clearInterval(spawner);
  }, [arState]);

  const handleTapArTarget = (target) => {
    if (arState !== 'playing') return;
    const nextCombo = arCombo + 1;
    const bonus = Math.min(15, Math.floor(nextCombo / 3) * 5);
    const gained = target.pts + bonus;

    if (target.kind === 'boost') {
      // 保濕乳液：一次淨化場上所有壞誘因並閃耀舒緩光波！
      setArFlash(true);
      setTimeout(() => setArFlash(false), 320);
      setArTargets((prev) => {
        const badCount = prev.filter((tItem) => tItem.kind === 'bad').length;
        const totalBoost = gained + badCount * 10;
        arScoreRef.current += totalBoost;
        setArScore(arScoreRef.current);
        setArCleaned((c) => c + 1 + badCount);
        return [];
      });
    } else {
      if (target.kind === 'ice') {
        setArTimeLeft((tm) => Math.min(35, tm + 2));
      }
      arScoreRef.current += gained;
      setArScore(arScoreRef.current);
      setArCleaned((c) => c + 1);
      setArTargets((prev) => prev.filter((tItem) => tItem.id !== target.id));
    }

    setArCombo(nextCombo);
    const burstId = `${Date.now()}_${Math.random()}`;
    setArBursts((prev) => [
      ...prev.slice(-6),
      {
        id: burstId,
        x: target.x,
        y: target.y,
        text: target.kind === 'boost' ? (isZh ? '✨ 全場舒緩！' : '✨ Soothing Wave!') : target.kind === 'ice' ? `+${gained} / +2s 🧊` : `+${gained} ✨`
      }
    ]);
    setTimeout(() => {
      setArBursts((prev) => prev.filter((b) => b.id !== burstId));
    }, 650);
  };

  // ================= 癢癢跑酷 Canvas 遊戲邏輯 =================
  const triggerParkourJump = () => {
    const eng = pkEngineRef.current;
    if (!eng || !eng.running) return;
    if (eng.jumpsLeft > 0) {
      eng.vy = eng.jumpsLeft === 2 ? -10.8 : -9.6;
      eng.jumpsLeft -= 1;
    }
  };

  const stopParkourLoop = () => {
    if (pkLoopRef.current) {
      cancelAnimationFrame(pkLoopRef.current);
      pkLoopRef.current = null;
    }
    if (pkEngineRef.current) {
      pkEngineRef.current.running = false;
    }
  };

  useEffect(() => {
    if (subTab !== 'parkour') {
      stopParkourLoop();
      if (pkState === 'playing') setPkState('idle');
    }
  }, [subTab]);

  useEffect(() => () => stopParkourLoop(), []);

  useEffect(() => {
    if (pkState !== 'playing') return;
    const onKeyDown = (e) => {
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        e.preventDefault();
        triggerParkourJump();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pkState]);

  const startParkourGame = () => {
    stopParkourLoop();
    setPkScore(0);
    setPkShield(false);
    setPkEarnedPts(0);
    setPkState('playing');

    setTimeout(() => {
      const canvas = pkCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const W = 640;
      const H = 260;
      const groundY = 212;

      const eng = {
        running: true,
        playerX: 82,
        playerY: groundY - 40,
        playerW: 36,
        playerH: 40,
        vy: 0,
        jumpsLeft: 2,
        shield: false,
        invulnFrames: 0,
        speed: 4.5,
        distance: 0,
        bonusPts: 0,
        frame: 0,
        nextObstacleIn: 55,
        nextCollectIn: 40,
        obstacles: [],
        collectibles: [],
        clouds: [
          { x: 90, y: 42, r: 22 },
          { x: 310, y: 60, r: 26 },
          { x: 520, y: 38, r: 20 }
        ]
      };
      pkEngineRef.current = eng;

      const OB_TYPES = ['🦠', '🌵', '🔥'];

      const step = () => {
        if (!eng.running) return;
        eng.frame += 1;
        eng.speed = Math.min(8.4, 4.5 + eng.frame * 0.0016);
        eng.distance += eng.speed * 0.12;
        if (eng.invulnFrames > 0) eng.invulnFrames -= 1;

        // 重力與落地
        eng.vy += 0.56;
        eng.playerY += eng.vy;
        if (eng.playerY >= groundY - eng.playerH) {
          eng.playerY = groundY - eng.playerH;
          eng.vy = 0;
          eng.jumpsLeft = 2;
        }

        // 生成障礙物
        eng.nextObstacleIn -= 1;
        if (eng.nextObstacleIn <= 0) {
          const icon = OB_TYPES[Math.floor(Math.random() * OB_TYPES.length)];
          const isFlying = icon === '🔥' && Math.random() < 0.35;
          eng.obstacles.push({
            x: W + 24,
            y: isFlying ? groundY - 76 : groundY - 34,
            size: 32,
            icon
          });
          eng.nextObstacleIn = Math.max(46, Math.round(92 - eng.speed * 4 + Math.random() * 44));
        }

        // 生成保濕水滴與護盾愛心
        eng.nextCollectIn -= 1;
        if (eng.nextCollectIn <= 0) {
          const isShieldHeart = Math.random() < 0.25;
          eng.collectibles.push({
            x: W + 24,
            y: groundY - (52 + Math.random() * 76),
            size: 28,
            icon: isShieldHeart ? '💙' : '💧',
            isShield: isShieldHeart
          });
          eng.nextCollectIn = 65 + Math.floor(Math.random() * 55);
        }

        // 更新障礙物與碰撞檢測
        let hitFatal = false;
        eng.obstacles.forEach((ob) => { ob.x -= eng.speed; });
        eng.obstacles = eng.obstacles.filter((ob) => {
          if (ob.x < -50) return false;
          const overlap =
            eng.playerX + 6 < ob.x + ob.size - 4 &&
            eng.playerX + eng.playerW - 6 > ob.x + 4 &&
            eng.playerY + 6 < ob.y + ob.size - 4 &&
            eng.playerY + eng.playerH - 4 > ob.y + 4;
          if (overlap && eng.invulnFrames <= 0) {
            if (eng.shield) {
              eng.shield = false;
              eng.invulnFrames = 36;
              setPkShield(false);
              return false;
            }
            hitFatal = true;
          }
          return true;
        });

        // 更新收集品
        eng.collectibles.forEach((c) => { c.x -= eng.speed; });
        eng.collectibles = eng.collectibles.filter((c) => {
          if (c.x < -40) return false;
          const overlap =
            eng.playerX < c.x + c.size &&
            eng.playerX + eng.playerW > c.x &&
            eng.playerY < c.y + c.size &&
            eng.playerY + eng.playerH > c.y;
          if (overlap) {
            eng.bonusPts += c.isShield ? 25 : 15;
            if (c.isShield) {
              eng.shield = true;
              setPkShield(true);
            }
            return false;
          }
          return true;
        });

        const totalScore = Math.floor(eng.distance) + eng.bonusPts;
        if (eng.frame % 4 === 0 || hitFatal) setPkScore(totalScore);

        // 繪製場景
        const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
        if (darkMode) {
          skyGrad.addColorStop(0, '#071528');
          skyGrad.addColorStop(1, '#123052');
        } else {
          skyGrad.addColorStop(0, '#60b6f8');
          skyGrad.addColorStop(1, '#dcf2ff');
        }
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, W, H);

        // 漂浮雲朵或星雲
        eng.clouds.forEach((cl) => {
          cl.x -= eng.speed * 0.25;
          if (cl.x < -50) cl.x = W + 50;
          ctx.fillStyle = darkMode ? 'rgba(186,230,253,0.12)' : 'rgba(255,255,255,0.75)';
          ctx.beginPath();
          ctx.arc(cl.x, cl.y, cl.r, 0, Math.PI * 2);
          ctx.arc(cl.x + cl.r * 0.8, cl.y + 4, cl.r * 0.75, 0, Math.PI * 2);
          ctx.arc(cl.x - cl.r * 0.8, cl.y + 6, cl.r * 0.65, 0, Math.PI * 2);
          ctx.fill();
        });

        // 跑道地面
        ctx.fillStyle = darkMode ? '#0f2942' : '#34d399';
        ctx.fillRect(0, groundY, W, H - groundY);
        ctx.fillStyle = darkMode ? '#14b8a6' : '#10b981';
        ctx.fillRect(0, groundY, W, 6);

        // 地面速度標線
        ctx.fillStyle = darkMode ? 'rgba(94,234,212,0.22)' : 'rgba(255,255,255,0.45)';
        const dashOffset = (eng.frame * eng.speed) % 48;
        for (let gx = -dashOffset; gx < W; gx += 48) {
          ctx.fillRect(gx, groundY + 18, 22, 4);
        }

        // 繪製主角（保濕護盾小勇士）
        ctx.save();
        if (eng.invulnFrames > 0 && eng.invulnFrames % 6 < 3) ctx.globalAlpha = 0.45;
        if (eng.shield) {
          ctx.beginPath();
          ctx.arc(eng.playerX + eng.playerW / 2, eng.playerY + eng.playerH / 2, 27, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(56, 189, 248, 0.26)';
          ctx.fill();
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = '#38bdf8';
          ctx.stroke();
        }
        ctx.font = '34px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🦸', eng.playerX + eng.playerW / 2, eng.playerY + eng.playerH / 2 + 2);
        ctx.restore();

        // 繪製收集品與障礙物
        ctx.font = '26px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        eng.collectibles.forEach((c) => ctx.fillText(c.icon, c.x + c.size / 2, c.y + c.size / 2));

        ctx.font = '30px sans-serif';
        eng.obstacles.forEach((ob) => ctx.fillText(ob.icon, ob.x + ob.size / 2, ob.y + ob.size / 2));

        if (hitFatal) {
          eng.running = false;
          setPkState('gameover');
          const ptsWon = totalScore > 0 ? Math.max(8, Math.min(40, Math.round(totalScore / 10))) : 5;
          setPkEarnedPts(ptsWon);
          awardGamePoints(ptsWon, { bestParkourScore: Math.max(gData.bestParkourScore || 0, totalScore) });
          showToast(
            isZh
              ? `🏃 癢癢跑酷結束！得分 ${totalScore}，獲得 +${ptsWon} 舒膚點數！`
              : `🏃 Parkour finished! Score ${totalScore}, earned +${ptsWon} points!`
          );
          return;
        }

        pkLoopRef.current = requestAnimationFrame(step);
      };

      pkLoopRef.current = requestAnimationFrame(step);
    }, 50);
  };

  // ================= 獎勵兌換區操作 =================
  const allRewards = [...DEFAULT_REWARDS, ...(gData.customRewards || [])];

  const handleRedeemReward = (rw) => {
    if ((gData.points || 0) < rw.cost) {
      showToast(
        isZh
          ? `點數還差 ${rw.cost - (gData.points || 0)} 點，快去完成親子任務或玩小遊戲集點吧！`
          : `Need ${rw.cost - (gData.points || 0)} more points!`,
        'error'
      );
      return;
    }
    const voucher = {
      id: `v_${Date.now()}`,
      rewardTitle: rw.title,
      icon: rw.icon || '🎁',
      cost: rw.cost,
      timestamp: Date.now(),
      delivered: false
    };
    const nextData = {
      ...gData,
      points: (gData.points || 0) - rw.cost,
      redeemedHistory: [voucher, ...(gData.redeemedHistory || [])]
    };
    persistGData(nextData);
    showToast(isZh ? `🎁 成功兌換「${rw.title}」！已存入下方兌換憑證。` : `🎁 Redeemed "${rw.title}"!`);
  };

  const handleAddCustomReward = (e) => {
    e.preventDefault();
    const title = newRewardTitle.trim();
    if (!title) return;
    const cost = Math.max(10, Math.min(2000, Number(newRewardCost) || 80));
    const rwObj = {
      id: `crw_${Date.now()}`,
      icon: newRewardIcon || '🎁',
      title,
      desc: isZh ? '家長自訂專屬鼓勵獎勵' : 'Custom parent reward',
      cost
    };
    const nextData = { ...gData, customRewards: [...(gData.customRewards || []), rwObj] };
    persistGData(nextData);
    setNewRewardTitle('');
    showToast(isZh ? '已新增專屬獎勵項目！' : 'Custom reward added!');
  };

  const handleToggleVoucherDelivered = (vid) => {
    const nextHistory = (gData.redeemedHistory || []).map((v) =>
      v.id === vid ? { ...v, delivered: !v.delivered } : v
    );
    persistGData({ ...gData, redeemedHistory: nextHistory });
  };

  const handleDeleteCustomReward = (rid) => {
    persistGData({ ...gData, customRewards: (gData.customRewards || []).filter((r) => r.id !== rid) });
  };

  // 小勇士稱號計算
  const totalPts = gData.totalEarned || 0;
  const heroRank =
    totalPts >= 500
      ? isZh ? '👑 舒膚傳奇勇士' : '👑 Skin Care Legend'
      : totalPts >= 250
      ? isZh ? '🛡️ 防癢大英雄' : '🛡️ Itch-Free Hero'
      : totalPts >= 100
      ? isZh ? '⭐ 舒膚小隊長' : '⭐ Care Captain'
      : isZh ? '🌱 舒膚小新手' : '🌱 Care Rookie';

  const doneCount = allQuests.filter((q) => todayDoneIds.includes(q.id)).length;
  const progressPct = allQuests.length > 0 ? Math.round((doneCount / allQuests.length) * 100) : 0;

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-5 relative">
      {/* 頁首標題卡片 */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            stopArCamera();
            stopParkourLoop();
            setActiveTab('play_edu');
            setView('dashboard');
          }}
          className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition shrink-0"
        >
          <ChevronLeft size={22} />
        </button>
        <div className="w-11 h-11 rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-100 flex items-center justify-center shrink-0">
          <Trophy size={23} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 leading-tight">{ui.title}</h2>
          <p className="text-xs text-slate-500 mt-0.5 truncate">{heroRank}</p>
        </div>
        <div className="px-3.5 py-1.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-right shrink-0">
          <div className="text-[10px] font-bold">{ui.pointsLabel}</div>
          <div className="text-lg font-black leading-tight">⭐ {gData.points || 0}</div>
        </div>
      </div>

      {/* 點數與今日任務進度總覽橫幅 */}
      <div className="bg-white rounded-3xl p-5 shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-sm font-extrabold text-slate-800">{ui.todayProgress}</span>
            <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              {doneCount} / {allQuests.length}
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs font-extrabold text-amber-700">
            <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200">
              🔥 {ui.streakLabel} {gData.streak || 1} {isZh ? '天' : 'd'}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
              {heroRank}
            </span>
          </div>
        </div>
        <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-500 to-amber-400 transition-all duration-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* 四段子分頁切換列 */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-slate-200/70 p-1.5 rounded-2xl">
        <button
          type="button"
          onClick={() => setSubTab('quests')}
          className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition ${
            subTab === 'quests' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <CheckCircle size={15} className="shrink-0" />
          <span className="truncate">{ui.tabQuests}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('ar_clean')}
          className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition ${
            subTab === 'ar_clean' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Camera size={15} className="shrink-0" />
          <span className="truncate">{ui.tabAR}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('parkour')}
          className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition ${
            subTab === 'parkour' ? 'bg-white text-violet-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Gamepad2 size={15} className="shrink-0" />
          <span className="truncate">{ui.tabParkour}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('rewards')}
          className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition ${
            subTab === 'rewards' ? 'bg-white text-amber-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Gift size={15} className="shrink-0" />
          <span className="truncate">{ui.tabRewards}</span>
        </button>
      </div>

      {/* ================= 子分頁 1：親子共同任務 ================= */}
      {subTab === 'quests' && (
        <div className="space-y-5 animate-[fadeIn_0.25s_ease-out]">
          <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-3.5">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
                <Star size={19} className="text-amber-500" />
                {isZh ? '今日親子共同照護任務' : 'Today’s Parent-Child Care Quests'}
              </h3>
              <span className="text-xs font-bold text-slate-400">{todayKey}</span>
            </div>

            {loadingG ? (
              <div className="py-8 text-center text-sm font-bold text-slate-400 animate-pulse">Loading...</div>
            ) : (
              <div className="space-y-2.5">
                {allQuests.map((q) => {
                  const isDone = todayDoneIds.includes(q.id);
                  const autoReady = q.autoKey && todaySignals[q.autoKey];
                  const isCustom = q.id.startsWith('cq_');
                  return (
                    <div
                      key={q.id}
                      onClick={() => handleToggleQuest(q)}
                      className={`p-4 rounded-2xl border transition cursor-pointer flex items-center gap-3.5 ${
                        isDone
                          ? 'bg-emerald-50/70 border-emerald-200'
                          : 'bg-slate-50/80 hover:bg-slate-100/80 border-slate-200/80'
                      }`}
                    >
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center border-2 shrink-0 transition ${
                          isDone
                            ? 'bg-emerald-500 border-emerald-500 text-white'
                            : 'bg-white border-slate-300 text-transparent'
                        }`}
                      >
                        <Check size={16} />
                      </div>
                      <span className="text-2xl shrink-0">{q.icon}</span>
                      <div className="flex-1 min-w-0">
                        <div className={`font-extrabold text-sm sm:text-base leading-snug ${isDone ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                          {q.title}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                            +{q.points} {isZh ? '點' : 'pts'}
                          </span>
                          {autoReady && !isDone && (
                            <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
                              ✨ {isZh ? '系統已偵測今日紀錄，點我領點數！' : 'Detected today’s log — tap to claim!'}
                            </span>
                          )}
                          {q.autoKey && !autoReady && !isDone && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setView(q.autoKey === 'flare' ? 'ad_flare' : 'ad_footprint');
                              }}
                              className="text-[11px] font-bold text-blue-600 hover:underline"
                            >
                              {isZh ? '前往記錄 →' : 'Go log →'}
                            </button>
                          )}
                        </div>
                      </div>
                      {isCustom && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteCustomQuest(q.id);
                          }}
                          className="p-2 rounded-xl bg-white border border-slate-200 text-slate-400 hover:text-rose-600 transition shrink-0"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 家長自訂親子任務 */}
          <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-3">
            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Plus size={18} className="text-emerald-600" />
              {isZh ? '家長新增專屬親子任務' : 'Add Custom Family Quest'}
            </h3>
            <form onSubmit={handleAddCustomQuest} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={newQuestTitle}
                onChange={(e) => setNewQuestTitle(e.target.value)}
                placeholder={isZh ? '例如：今天有準時擦醫師開的藥膏、多喝白開水' : 'e.g. Apply prescribed ointment on time'}
                className="flex-1 bg-slate-50/80 focus:bg-white border border-slate-200 px-3.5 py-2.5 rounded-xl text-sm outline-none focus:ring-2 focus:ring-emerald-400"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  min="5"
                  max="100"
                  step="5"
                  value={newQuestPts}
                  onChange={(e) => setNewQuestPts(e.target.value)}
                  className="w-24 bg-slate-50/80 focus:bg-white border border-slate-200 px-3 py-2.5 rounded-xl text-sm font-bold text-center outline-none focus:ring-2 focus:ring-emerald-400"
                  title={isZh ? '獎勵點數' : 'Points'}
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-sm shadow-sm transition shrink-0"
                >
                  {isZh ? '新增任務' : 'Add'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= 子分頁 2：癢癢大掃除 AR 互動遊戲 ================= */}
      {subTab === 'ar_clean' && (
        <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-4 animate-[fadeIn_0.25s_ease-out]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                🫧 {isZh ? '癢癢大掃除 AR 遊戲' : 'Itch Cleanup AR Game'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isZh
                  ? '點擊畫面上的塵蟎 🦠 與抓癢怪 👹 進行大掃除！點到保濕乳液 🧴 可發動全場舒緩光波，冰敷袋 🧊 可延長時間！'
                  : 'Tap dust mites 🦠 & itch imps 👹 to clean! Tap lotion 🧴 for a soothing wave and ice 🧊 for +2s!'}
              </p>
            </div>
            <button
              type="button"
              onClick={toggleArCamera}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border transition flex items-center gap-1.5 shrink-0 ${
                arUseCamera
                  ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50'
              }`}
            >
              <Camera size={14} />
              <span>{arUseCamera ? (isZh ? '切換回模擬實境' : 'Use Simulated AR') : (isZh ? '開啟真實相機 AR' : 'Enable Camera AR')}</span>
            </button>
          </div>

          {/* 遊戲狀態列 */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="p-3 rounded-2xl bg-blue-50/70 border border-blue-100 text-center">
              <div className="text-[11px] font-bold text-slate-500">{isZh ? '剩餘時間' : 'Time'}</div>
              <div className={`text-xl font-black ${arTimeLeft <= 8 && arState === 'playing' ? 'text-rose-600 animate-pulse' : 'text-blue-600'}`}>
                {arTimeLeft}s
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-100 text-center">
              <div className="text-[11px] font-bold text-slate-500">{isZh ? '目前得分' : 'Score'}</div>
              <div className="text-xl font-black text-emerald-600">{arScore}</div>
            </div>
            <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-100 text-center">
              <div className="text-[11px] font-bold text-slate-500">{isZh ? '最高紀錄' : 'Best'}</div>
              <div className="text-xl font-black text-amber-600">{Math.max(gData.bestArScore || 0, arScore)}</div>
            </div>
          </div>

          {/* AR 互動戰場舞台 */}
          <div
            className="relative w-full h-[340px] sm:h-[380px] rounded-3xl overflow-hidden border-2 border-blue-200 select-none"
            style={{
              background: arUseCamera
                ? '#000'
                : 'linear-gradient(180deg, #dbeafe 0%, #eff6ff 55%, #fef3c7 100%)'
            }}
          >
            {/* 真實相機畫面或模擬溫馨居家房間背景 */}
            {arUseCamera ? (
              <video ref={arVideoRef} autoPlay playsInline muted className="absolute inset-0 w-full h-full object-cover" />
            ) : (
              <div className="absolute inset-0 pointer-events-none">
                <div className="absolute top-6 left-8 w-24 h-16 rounded-2xl bg-sky-200/70 border-4 border-white/90 shadow-inner flex items-center justify-center text-2xl">☀️</div>
                <div className="absolute bottom-0 left-0 right-0 h-24 bg-amber-100/80 border-t-4 border-amber-200" />
                <div className="absolute bottom-8 left-6 right-6 sm:left-16 sm:right-16 h-20 rounded-t-3xl bg-white/85 border-2 border-indigo-100 shadow-sm flex items-center justify-around px-6">
                  <span className="text-3xl opacity-80">🛏️</span>
                  <span className="text-3xl opacity-80">🧸</span>
                  <span className="text-3xl opacity-80">🪴</span>
                </div>
                <span className="absolute top-3 right-3 text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-white/80 text-blue-700 border border-blue-200">
                  AR SIMULATED ROOM
                </span>
              </div>
            )}

            {/* AR 掃描瞄準框裝飾 */}
            <div className="absolute inset-3 border border-white/40 rounded-2xl pointer-events-none" />

            {/* 乳液全場舒緩光波 */}
            {arFlash && (
              <div className="absolute inset-0 bg-teal-300/45 pointer-events-none animate-pulse z-20" />
            )}

            {/* 進行中：浮動誘因目標 */}
            {arState === 'playing' && arTargets.map((tg) => (
              <button
                key={tg.id}
                type="button"
                onClick={() => handleTapArTarget(tg)}
                style={{ left: `${tg.x}%`, top: `${tg.y}%`, transform: 'translate(-50%, -50%)' }}
                className={`absolute z-10 w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-full flex flex-col items-center justify-center shadow-lg active:scale-75 transition-transform ${
                  tg.kind === 'bad'
                    ? 'bg-white/90 border-2 border-rose-400 hover:scale-110'
                    : 'bg-teal-50/95 border-2 border-teal-400 hover:scale-110 ring-4 ring-teal-300/40'
                }`}
              >
                <span className="text-2xl sm:text-3xl leading-none">{tg.icon}</span>
                <span className="text-[10px] font-black text-slate-700 mt-0.5 leading-none">{tg.label}</span>
              </button>
            ))}

            {/* 點擊爆裂加分提示 */}
            {arBursts.map((b) => (
              <div
                key={b.id}
                style={{ left: `${b.x}%`, top: `${b.y}%`, transform: 'translate(-50%, -50%)' }}
                className="absolute z-30 pointer-events-none px-2.5 py-1 rounded-full bg-slate-900/80 text-amber-300 font-black text-xs shadow-md animate-bounce whitespace-nowrap"
              >
                {b.text}
              </div>
            ))}

            {/* 待命畫面 */}
            {arState === 'idle' && (
              <div className="absolute inset-0 bg-slate-900/45 backdrop-blur-[2px] z-20 flex flex-col items-center justify-center p-6 text-center text-white space-y-4">
                <div className="text-5xl">🦠 ➔ 🫧</div>
                <div className="font-black text-xl sm:text-2xl">{isZh ? '準備好消滅房間裡的癢癢怪了嗎？' : 'Ready to Sweep Away Itch Monsters?'}</div>
                <p className="text-xs sm:text-sm text-white/90 max-w-sm">
                  {isZh ? '30 秒內點擊畫面清除塵蟎與抓癢怪，分數將自動換算成舒膚點數！' : 'Tap triggers within 30 seconds to earn Care Points!'}
                </p>
                <button
                  type="button"
                  onClick={startArGame}
                  className="px-7 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white font-black text-base shadow-xl flex items-center gap-2 transition active:scale-95"
                >
                  <Play size={18} /> {isZh ? '開始癢癢大掃除！' : 'Start AR Cleanup'}
                </button>
              </div>
            )}

            {/* 結算畫面 */}
            {arState === 'finished' && (
              <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm z-20 flex flex-col items-center justify-center p-6 text-center text-white space-y-3 animate-[fadeIn_0.25s_ease-out]">
                <div className="text-5xl">🏆</div>
                <div className="font-black text-2xl">{isZh ? '大掃除成功！' : 'Cleanup Complete!'}</div>
                <div className="text-sm font-bold text-slate-200">
                  {isZh ? `共清除 ${arCleaned} 個目標・總分 ${arScore}` : `Cleaned ${arCleaned} targets · Score ${arScore}`}
                </div>
                <div className="px-4 py-1.5 rounded-full bg-amber-400 text-slate-900 font-black text-base shadow-md">
                  + {arEarnedPts} {isZh ? '舒膚點數已入帳！' : 'Care Points Earned!'}
                </div>
                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={startArGame}
                    className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-sm flex items-center gap-1.5 shadow-md transition"
                  >
                    <RotateCcw size={16} /> {isZh ? '再玩一次' : 'Play Again'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubTab('rewards')}
                    className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-sm flex items-center gap-1.5 shadow-md transition"
                  >
                    <Gift size={16} /> {isZh ? '去兌換獎勵' : 'Rewards'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= 子分頁 3：癢癢跑酷小遊戲 ================= */}
      {subTab === 'parkour' && (
        <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-4 animate-[fadeIn_0.25s_ease-out]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                🏃 {isZh ? '癢癢跑酷大冒險' : 'Itch Parkour Runner'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isZh
                  ? '跳過塵蟎 🦠、刺球 🌵 與悶熱火球 🔥，收集保濕水滴 💧 與護盾愛心 💙（支援二段跳）！'
                  : 'Jump over mites 🦠, spikes 🌵 & heat 🔥; collect lotion drops 💧 & shield hearts 💙 (double-jump enabled)!'}
              </p>
            </div>
            {pkShield && pkState === 'playing' && (
              <span className="px-3 py-1 rounded-full bg-sky-100 text-sky-700 border border-sky-200 text-xs font-black animate-pulse">
                🛡️ {isZh ? '保濕護盾啟動中' : 'Moisture Shield Active'}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-2xl bg-violet-50/70 border border-violet-100 text-center">
              <div className="text-[11px] font-bold text-slate-500">{isZh ? '本次奔跑分數' : 'Run Score'}</div>
              <div className="text-2xl font-black text-violet-600">{pkScore}</div>
            </div>
            <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-100 text-center">
              <div className="text-[11px] font-bold text-slate-500">{isZh ? '歷史最高分' : 'Best Score'}</div>
              <div className="text-2xl font-black text-amber-600">{Math.max(gData.bestParkourScore || 0, pkScore)}</div>
            </div>
          </div>

          <div className="relative w-full rounded-3xl overflow-hidden border-2 border-violet-200 bg-slate-900 select-none">
            <canvas
              ref={pkCanvasRef}
              width={640}
              height={260}
              onPointerDown={triggerParkourJump}
              className="w-full h-auto block cursor-pointer touch-manipulation"
              style={{ minHeight: '220px' }}
            />

            {pkState === 'idle' && (
              <div className="absolute inset-0 bg-slate-900/65 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center text-white space-y-3">
                <div className="text-5xl">🦸💨</div>
                <div className="font-black text-xl sm:text-2xl">{isZh ? '癢癢跑酷：守護肌膚大衝刺！' : 'Itch Parkour Dash!'}</div>
                <p className="text-xs sm:text-sm text-white/85 max-w-sm">
                  {isZh ? '點擊畫面、按空白鍵或下方大按鈕即可跳躍（連點兩下可二段跳）' : 'Tap screen, press Space, or use the Jump button below (double-jump supported).'}
                </p>
                <button
                  type="button"
                  onClick={startParkourGame}
                  className="px-7 py-3.5 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white font-black text-base shadow-xl flex items-center gap-2 transition active:scale-95"
                >
                  <Play size={18} /> {isZh ? '開始跑酷！' : 'Start Run'}
                </button>
              </div>
            )}

            {pkState === 'gameover' && (
              <div className="absolute inset-0 bg-slate-900/75 backdrop-blur-sm flex flex-col items-center justify-center p-5 text-center text-white space-y-3 animate-[fadeIn_0.25s_ease-out]">
                <div className="text-4xl">🏁</div>
                <div className="font-black text-2xl">{isZh ? `跑酷得分：${pkScore}` : `Score: ${pkScore}`}</div>
                <div className="px-4 py-1.5 rounded-full bg-amber-400 text-slate-900 font-black text-sm shadow-md">
                  + {pkEarnedPts} {isZh ? '舒膚點數已入帳！' : 'Care Points Earned!'}
                </div>
                <div className="flex gap-3 pt-1">
                  <button
                    type="button"
                    onClick={startParkourGame}
                    className="px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-extrabold text-sm flex items-center gap-1.5 shadow-md transition"
                  >
                    <RotateCcw size={16} /> {isZh ? '再跑一次' : 'Run Again'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubTab('rewards')}
                    className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-sm flex items-center gap-1.5 shadow-md transition"
                  >
                    <Gift size={16} /> {isZh ? '兌換獎勵' : 'Rewards'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {pkState === 'playing' && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                triggerParkourJump();
              }}
              className="w-full py-4 rounded-2xl bg-violet-600 hover:bg-violet-700 active:scale-[0.98] text-white font-black text-lg shadow-md transition touch-manipulation"
            >
              ⬆️ {isZh ? '跳躍！（連按可二段跳）' : 'JUMP! (Tap twice to double-jump)'}
            </button>
          )}
        </div>
      )}

      {/* ================= 子分頁 4：獎勵兌換區 ================= */}
      {subTab === 'rewards' && (
        <div className="space-y-5 animate-[fadeIn_0.25s_ease-out]">
          {/* 可兌換照護用品與親子獎勵清單 */}
          <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <Gift size={20} className="text-amber-500" />
                  {isZh ? '舒膚照護用品與親子獎勵兌換區' : 'Care Supplies & Family Rewards'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isZh ? '完成日常紀錄與小遊戲累積點數，即可兌換保濕照護用品或親子獎勵券！' : 'Redeem points earned from quests and games for care supplies or family rewards!'}
                </p>
              </div>
              <span className="px-3.5 py-1.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 font-black text-sm">
                ⭐ {gData.points || 0} {isZh ? '點可用' : 'pts'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {allRewards.map((rw) => {
                const canAfford = (gData.points || 0) >= rw.cost;
                const isCustom = rw.id.startsWith('crw_');
                return (
                  <div
                    key={rw.id}
                    className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/80 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-2xl shrink-0 shadow-sm">
                        {rw.icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-extrabold text-sm sm:text-base text-slate-900 leading-snug">{rw.title}</div>
                        <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{rw.desc}</p>
                      </div>
                      {isCustom && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomReward(rw.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 transition shrink-0"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                      <span className="text-sm font-black text-amber-700">⭐ {rw.cost} {isZh ? '點' : 'pts'}</span>
                      <button
                        type="button"
                        onClick={() => handleRedeemReward(rw)}
                        className={`px-4 py-2 rounded-xl text-xs font-extrabold transition ${
                          canAfford
                            ? 'bg-amber-500 hover:bg-amber-600 text-white shadow-sm active:scale-95'
                            : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {canAfford ? (isZh ? '立即兌換' : 'Redeem') : (isZh ? '點數不足' : 'Not Enough')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 家長自訂獎勵表單 */}
          <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-3">
            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Plus size={18} className="text-amber-500" />
              {isZh ? '家長新增專屬獎勵' : 'Add Custom Parent Reward'}
            </h3>
            <form onSubmit={handleAddCustomReward} className="flex flex-col sm:flex-row gap-2.5">
              <select
                value={newRewardIcon}
                onChange={(e) => setNewRewardIcon(e.target.value)}
                className="bg-slate-50/80 border border-slate-200 px-3 py-2.5 rounded-xl text-base outline-none"
              >
                <option value="🎁">🎁</option>
                <option value="🧴">🧴</option>
                <option value="🧊">🧊</option>
                <option value="📚">📚</option>
                <option value="🎨">🎨</option>
                <option value="🚲">🚲</option>
              </select>
              <input
                type="text"
                value={newRewardTitle}
                onChange={(e) => setNewRewardTitle(e.target.value)}
                placeholder={isZh ? '例如：週末一起去科工館、買新水彩筆' : 'e.g. Science museum trip, new art set'}
                className="flex-1 bg-slate-50/80 focus:bg-white border border-slate-200 px-3.5 py-2.5 rounded-xl text-sm outline-none focus:ring-2 focus:ring-amber-400"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  min="10"
                  max="2000"
                  step="10"
                  value={newRewardCost}
                  onChange={(e) => setNewRewardCost(e.target.value)}
                  className="w-24 bg-slate-50/80 focus:bg-white border border-slate-200 px-3 py-2.5 rounded-xl text-sm font-bold text-center outline-none focus:ring-2 focus:ring-amber-400"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl text-sm shadow-sm transition shrink-0"
                >
                  {isZh ? '加入獎勵' : 'Add'}
                </button>
              </div>
            </form>
          </div>

          {/* 已兌換憑證紀錄 */}
          <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-3">
            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              🎟️ {isZh ? '已兌換獎勵憑證' : 'Redeemed Reward Vouchers'}
              <span className="text-xs font-bold bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">
                {(gData.redeemedHistory || []).length}
              </span>
            </h3>

            {(gData.redeemedHistory || []).length === 0 ? (
              <div className="py-8 text-center text-xs sm:text-sm font-semibold text-slate-400 bg-slate-50/70 rounded-2xl border border-dashed border-slate-200">
                {isZh ? '尚未兌換任何獎勵，集滿點數後快來兌換第一個獎品吧！' : 'No vouchers yet. Redeem your first reward above!'}
              </div>
            ) : (
              <div className="space-y-2.5">
                {(gData.redeemedHistory || []).map((v) => (
                  <div
                    key={v.id}
                    className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${
                      v.delivered ? 'bg-slate-50/70 border-slate-200 opacity-75' : 'bg-amber-50/60 border-amber-200'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-2xl">{v.icon}</span>
                      <div className="min-w-0">
                        <div className="font-extrabold text-sm text-slate-900 truncate">{v.rewardTitle}</div>
                        <div className="text-[11px] text-slate-500">
                          ⭐ {v.cost} {isZh ? '點' : 'pts'} · {new Date(v.timestamp).toLocaleDateString(isZh ? 'zh-TW' : 'en-US')}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleVoucherDelivered(v.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                          v.delivered
                            ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50'
                        }`}
                      >
                        {v.delivered ? (isZh ? '✓ 家長已發放' : '✓ Delivered') : (isZh ? '標記已發放' : 'Mark Delivered')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleSendToLine(
                            `🎁 異起舒膚｜DermaCare 親子獎勵兌換通知\n孩子完成照護任務並兌換了：「${v.rewardTitle}」（使用 ${v.cost} 舒膚點數）！請爸媽幫忙發放鼓勵喔 👏`
                          )
                        }
                        className="px-3 py-1.5 rounded-xl bg-[#06C755] hover:bg-[#05b34c] text-white text-xs font-bold flex items-center gap-1 transition"
                      >
                        <Share2 size={13} /> LINE
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/* 🌿 異位性皮膚炎專屬模組 5：環境守護與塵蟎日曆（戶外氣象＋室內 IoT 感測與空氣清淨機聯動＋動態塵蟎月曆） */
const ADF5EnvGuardView = () => {
  const {
    baseUser, appUser, db, appId, lang, t,
    setView, setActiveTab, showToast, addExp, handleSendToLine
  } = useAppContext();

  const isZh = lang.startsWith('zh');
  const getDateKey = (ms = Date.now()) => {
    const d = new Date(ms);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const todayKey = getDateKey();

  const ui = {
    title: t('ad_m5_title'),
    tabEnv: isZh ? '室內外環境守護' : 'Indoor & Outdoor',
    tabCal: isZh ? '動態塵蟎日曆' : 'Dust Mite Calendar',
    disclaimer: isZh
      ? '提醒：戶外氣象與室內 IoT 感測數據及防蟎日曆僅供居家環境管理與預防參考，若皮膚出現持續惡化或感染徵兆，請諮詢專業皮膚科醫師。'
      : 'Notice: Environmental metrics and cleaning schedules are for preventive home care reference only and do not replace professional medical advice.'
  };

  // 兩格極簡切換：室內外環境守護 / 動態塵蟎日曆
  const [subTab, setSubTab] = useState('env'); // 'env' | 'calendar'

  // 戶外即時氣象（背景自動載入）
  const [outdoor, setOutdoor] = useState({ temp: null, humidity: null, aqi: null, updatedAt: null });
  const [fetchingOutdoor, setFetchingOutdoor] = useState(false);

  // 室內 IoT 感測與空氣清淨機聯動狀態
  const [indoor, setIndoor] = useState({ temp: 25, humidity: 58, dust: 22 });
  const [autoPurifier, setAutoPurifier] = useState(true);
  const [manualPurifierOn, setManualPurifierOn] = useState(false);
  const [showIotConfig, setShowIotConfig] = useState(false);
  const [iotSensorUrl, setIotSensorUrl] = useState('');
  const [iotPurifierUrl, setIotPurifierUrl] = useState('');
  const [iotConnected, setIotConnected] = useState(false);
  const [fetchingIot, setFetchingIot] = useState(false);

  // 動態塵蟎日曆紀錄（雲端同步）
  const [cleanLogs, setCleanLogs] = useState({
    pillow: [],
    duvet: [],
    mattress: [],
    ventilate: []
  });
  const [loadingCloud, setLoadingCloud] = useState(false);

  // 載入雲端環境設定與防蟎打卡紀錄
  useEffect(() => {
    if (!baseUser || !appUser) return;
    let mounted = true;
    setLoadingCloud(true);
    getDoc(doc(db, 'artifacts', appId, 'public', 'data', 'ad_env_guard', appUser))
      .then((snap) => {
        if (!mounted) return;
        if (snap.exists()) {
          const d = snap.data();
          if (d.indoor) setIndoor((prev) => ({ ...prev, ...d.indoor }));
          if (typeof d.autoPurifier === 'boolean') setAutoPurifier(d.autoPurifier);
          if (typeof d.manualPurifierOn === 'boolean') setManualPurifierOn(d.manualPurifierOn);
          if (d.iotSensorUrl) setIotSensorUrl(d.iotSensorUrl);
          if (d.iotPurifierUrl) setIotPurifierUrl(d.iotPurifierUrl);
          if (d.cleanLogs) {
            setCleanLogs({
              pillow: Array.isArray(d.cleanLogs.pillow) ? d.cleanLogs.pillow : [],
              duvet: Array.isArray(d.cleanLogs.duvet) ? d.cleanLogs.duvet : [],
              mattress: Array.isArray(d.cleanLogs.mattress) ? d.cleanLogs.mattress : [],
              ventilate: Array.isArray(d.cleanLogs.ventilate) ? d.cleanLogs.ventilate : []
            });
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoadingCloud(false);
      });
    return () => { mounted = false; };
  }, [baseUser, appUser, db, appId]);

  const persistEnvState = async (patch) => {
    if (!baseUser || !appUser) return;
    try {
      await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'ad_env_guard', appUser), patch, { merge: true });
    } catch (e) {}
  };

  // 背景自動串接戶外氣象與 AQI（免手動操作）
  const fetchOutdoorEnv = async (useGps = false, notify = false) => {
    setFetchingOutdoor(true);
    try {
      const loc = await getSmartLocation(useGps);
      const [wRes, aRes] = await Promise.all([
        fetch(`https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&current=temperature_2m,relative_humidity_2m`),
        fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${loc.lat}&longitude=${loc.lon}&current=european_aqi`)
      ]);
      if (wRes.ok && aRes.ok) {
        const wData = await wRes.json();
        const aData = await aRes.json();
        setOutdoor({
          temp: Math.round(wData.current.temperature_2m),
          humidity: Math.round(wData.current.relative_humidity_2m),
          aqi: Math.round(aData.current.european_aqi),
          updatedAt: Date.now()
        });
        if (notify) showToast(isZh ? '已更新戶外即時氣象與空氣品質！' : 'Updated live outdoor weather & AQI!');
      }
    } catch (e) {
      if (notify) showToast(isZh ? '暫時無法連線氣象服務' : 'Weather service unavailable', 'error');
    }
    setFetchingOutdoor(false);
  };

  useEffect(() => {
    fetchOutdoorEnv(false, false);
  }, []);

  // 嘗試讀取實體 ESP32 / IoT HTTP JSON 感測器
  const pullRealIotSensor = async (notify = true) => {
    const url = iotSensorUrl.trim();
    if (!url) {
      if (notify) showToast(isZh ? '請先填入 IoT 感測器資料網址（JSON）' : 'Enter IoT sensor URL first', 'error');
      return;
    }
    setFetchingIot(true);
    try {
      const controller = new AbortController();
      const tm = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(tm);
      if (!res.ok) throw new Error('HTTP error');
      const data = await res.json();
      const nextIndoor = {
        temp: Math.round(Number(data.temp ?? data.temperature ?? indoor.temp)),
        humidity: Math.round(Number(data.humidity ?? data.humid ?? indoor.humidity)),
        dust: Math.round(Number(data.dust ?? data.pm25 ?? data.pm2_5 ?? indoor.dust))
      };
      setIndoor(nextIndoor);
      setIotConnected(true);
      persistEnvState({ indoor: nextIndoor, iotSensorUrl: url, iotPurifierUrl: iotPurifierUrl.trim() });
      if (notify) showToast(isZh ? '✅ 已成功同步室內 IoT 感測器數據！' : '✅ Synced live IoT sensor data!');
    } catch (e) {
      setIotConnected(false);
      if (notify) showToast(isZh ? '無法連線至 IoT 網址，維持目前模擬數值' : 'IoT endpoint unreachable; using simulation', 'error');
    }
    setFetchingIot(false);
  };

  // 計算空氣清淨機／除濕聯動狀態
  const needsPurify = indoor.dust >= 35;
  const needsDehumidify = indoor.humidity >= 65;
  const purifierActive = autoPurifier ? (needsPurify || needsDehumidify || manualPurifierOn) : manualPurifierOn;
  const purifierModeText = !purifierActive
    ? isZh ? '待機省電中' : 'Standby'
    : needsPurify && needsDehumidify
    ? isZh ? '強力淨化＋除濕運轉中' : 'Turbo Purify + Dehumidify'
    : needsPurify
    ? isZh ? '過濾懸浮灰塵運轉中' : 'Dust Filtration Active'
    : needsDehumidify
    ? isZh ? '防蟎除濕淨化中' : 'Anti-Mite Dehumidify Active'
    : isZh ? '手動舒緩淨化中' : 'Manual Purify Active';

  // 若設定了實體清淨機 Webhook，狀態切換時通知硬體
  const triggerPurifierWebhook = async (turnOn) => {
    const url = iotPurifierUrl.trim();
    if (!url) return;
    try {
      await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ power: turnOn ? 'ON' : 'OFF', mode: purifierModeText, indoor })
      });
    } catch (e) {}
  };

  const applyIndoorPreset = (nextIndoor, label) => {
    setIndoor(nextIndoor);
    setIotConnected(false);
    persistEnvState({ indoor: nextIndoor });
    if (autoPurifier && (nextIndoor.dust >= 35 || nextIndoor.humidity >= 65)) {
      triggerPurifierWebhook(true);
      showToast(isZh ? `已切換「${label}」，空氣清淨機已自動啟動聯動！` : `Preset "${label}" applied — Purifier auto-activated!`, 'warning');
    } else {
      showToast(isZh ? `已切換為「${label}」環境情境` : `Switched to "${label}"`);
    }
  };

  // 戶外外出注意事項
  const outdoorTips = (() => {
    const tips = [];
    if (outdoor.temp !== null && outdoor.temp >= 28) {
      tips.push(isZh ? '☀️ 戶外偏悶熱，建議穿透氣純棉衣物並隨身帶濕毛巾輕壓擦汗，減少汗液刺激。' : '☀️ Warm outside — wear breathable cotton and blot sweat gently.');
    } else if (outdoor.temp !== null && outdoor.temp <= 16) {
      tips.push(isZh ? '🧥 氣溫較低偏冷，外出前先擦一層溫和保濕乳液保護肌膚屏障。' : '🧥 Cool weather — moisturize before heading out to protect skin barrier.');
    }
    if (outdoor.aqi !== null && outdoor.aqi >= 50) {
      tips.push(isZh ? '😷 空氣品質偏弱，外出建議配戴口罩，返家後儘快以溫涼水洗臉與更換外衣。' : '😷 Elevated AQI — wear a mask outdoors and rinse face after returning.');
    }
    if (outdoor.humidity !== null && outdoor.humidity < 45) {
      tips.push(isZh ? '💧 空氣乾燥，外出請隨身攜帶無香料保濕乳液隨時補擦。' : '💧 Dry air — carry fragrance-free moisturizer.');
    }
    if (tips.length === 0) {
      tips.push(isZh ? '✅ 目前戶外溫濕度與空氣品質尚屬穩定，適合適度戶外活動，流汗後記得擦乾補水。' : '✅ Outdoor conditions look comfortable. Remember to dry sweat and stay hydrated.');
    }
    return tips;
  })();

  // 室內外綜合通風與照護建議
  const ventilationAdvice = (() => {
    const outdoorGoodAir = outdoor.aqi === null || outdoor.aqi < 45;
    const outdoorLessHumid = outdoor.humidity === null || outdoor.humidity < indoor.humidity;
    if (indoor.dust >= 35 || !outdoorGoodAir) {
      return {
        tone: 'bg-rose-50/70 border-rose-200 text-rose-800',
        text: isZh
          ? '🪟 建議「緊閉門窗＋開啟空氣清淨機」：目前室內灰塵偏高或戶外空品偏弱，優先過濾空氣再通風。'
          : '🪟 Keep windows closed & run air purifier due to elevated dust or outdoor AQI.'
      };
    }
    if (indoor.humidity >= 65) {
      return {
        tone: 'bg-amber-50/70 border-amber-200 text-amber-900',
        text: outdoorLessHumid
          ? isZh
            ? '🪟 室內偏潮濕，戶外較乾爽：建議開窗對流通風 15 分鐘，並視情況開啟除濕維持在 50% 左右。'
            : '🪟 Indoor is humid while outdoor is drier — ventilate for 15 min or dehumidify to ~50%.'
          : isZh
          ? '💧 室內外皆偏潮濕（易滋生塵蟎）：建議關窗開啟除濕機，將濕度控制在 45–55%。'
          : '💧 Both indoor and outdoor are humid — keep windows closed and dehumidify to 45–55%.'
      };
    }
    if (indoor.humidity < 40) {
      return {
        tone: 'bg-sky-50/70 border-sky-200 text-sky-900',
        text: isZh
          ? '🧴 室內空氣偏乾燥（易誘發乾癢脫屑）：建議加強皮膚保濕次數，並在房內放一杯水維持舒適濕度。'
          : '🧴 Indoor air is dry — increase moisturizing frequency to prevent dryness.'
      };
    }
    return {
      tone: 'bg-emerald-50/70 border-emerald-200 text-emerald-800',
      text: isZh
        ? '✅ 室內環境處於理想防敏區間！建議每日定時開窗通風 10–15 分鐘，維持空氣流通。'
        : '✅ Indoor climate is in the ideal allergy-safe zone! Ventilate 10–15 min daily.'
    };
  })();

  // ================= 動態塵蟎風險與清潔週期計算 =================
  const miteRisk = (() => {
    if (indoor.humidity >= 65 || (indoor.humidity >= 60 && indoor.temp >= 20 && indoor.temp <= 30)) {
      return {
        level: 'high',
        label: isZh ? '高風險（塵蟎活躍）' : 'High Mite Risk',
        badge: 'bg-rose-100 text-rose-700 border-rose-200',
        hint: isZh ? '因室內濕度偏高，系統已自動縮短寢具建議清洗週期，請加強除濕與換洗！' : 'High humidity detected — cleaning intervals have been dynamically shortened!'
      };
    }
    if (indoor.humidity >= 55 || indoor.dust >= 35) {
      return {
        level: 'medium',
        label: isZh ? '中度留意' : 'Moderate Risk',
        badge: 'bg-amber-100 text-amber-800 border-amber-200',
        hint: isZh ? '建議維持每週通風與規律除濕，依標準週期換洗寢具。' : 'Keep regular ventilation and follow standard washing cycles.'
      };
    }
    return {
      level: 'low',
      label: isZh ? '低風險（環境乾爽）' : 'Low Mite Risk',
      badge: 'bg-emerald-100 text-emerald-700 border-emerald-200',
      hint: isZh ? '目前濕度不利塵蟎繁殖，繼續維持良好通風與定期清潔即可！' : 'Great humidity control! Maintain regular cleaning cycles.'
    };
  })();

  const isHighMite = miteRisk.level === 'high';
  const CARE_TASKS = [
    {
      key: 'pillow',
      icon: '🛏️',
      label: isZh ? '枕套與床包清洗' : 'Pillowcases & Sheets',
      baseDays: 14,
      targetDays: isHighMite ? 7 : 14
    },
    {
      key: 'duvet',
      icon: '🧣',
      label: isZh ? '棉被與被套換洗' : 'Duvet & Cover',
      baseDays: 21,
      targetDays: isHighMite ? 14 : 21
    },
    {
      key: 'mattress',
      icon: '🧸',
      label: isZh ? '保潔墊／絨毛玩偶除蟎' : 'Mattress Pad / Plush Toys',
      baseDays: 28,
      targetDays: isHighMite ? 14 : 28
    },
    {
      key: 'ventilate',
      icon: '🪟',
      label: isZh ? '居家通風與除濕檢查' : 'Daily Ventilation & Dehumidify',
      baseDays: 1,
      targetDays: 1
    }
  ];

  const handleLogCleanTask = (task) => {
    const arr = cleanLogs[task.key] || [];
    const now = Date.now();
    // 防止同日重複狂按洗版
    if (arr.length > 0 && getDateKey(arr[arr.length - 1]) === todayKey) {
      showToast(isZh ? `今天已經完成「${task.label}」囉！` : `Already logged "${task.label}" today!`);
      return;
    }
    const nextLogs = { ...cleanLogs, [task.key]: [...arr, now] };
    setCleanLogs(nextLogs);
    persistEnvState({ cleanLogs: nextLogs });
    addExp(5);
    showToast(isZh ? `✨ 已打卡完成「${task.label}」！` : `✨ Logged "${task.label}"!`);
  };

  // 本月小月曆資料（標記哪些日期有完成任何防蟎或通風打卡）
  const nowDate = new Date();
  const calYear = nowDate.getFullYear();
  const calMonth = nowDate.getMonth();
  const firstDayOfWeek = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const activeDaySet = new Set(
    Object.values(cleanLogs)
      .flat()
      .map((ts) => getDateKey(ts))
  );
  const weekLabels = isZh ? ['日', '一', '二', '三', '四', '五', '六'] : ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

  const shareEnvSummary = () => {
    const outStr = outdoor.temp !== null ? `${outdoor.temp}°C / ${outdoor.humidity}% / AQI ${outdoor.aqi}` : '--';
    const msg = `🌿 異起舒膚｜DermaCare 環境守護報告\n☀️ 戶外氣象：${outStr}\n🏠 室內 IoT：${indoor.temp}°C / 濕度 ${indoor.humidity}% / PM2.5 ${indoor.dust}\n💨 空氣清淨機：${purifierModeText}\n🛡️ 塵蟎風險：${miteRisk.label}\n💡 建議：${ventilationAdvice.text}`;
    handleSendToLine(msg);
  };

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 space-y-5 relative">
      {/* 頁首標題卡 */}
      <div className="bg-white rounded-3xl p-4 shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            setActiveTab('atopic');
            setView('dashboard');
          }}
          className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition shrink-0"
        >
          <ChevronLeft size={22} />
        </button>
        <div className="w-10 h-10 rounded-2xl bg-sky-50 text-sky-600 ring-1 ring-sky-100 flex items-center justify-center shrink-0">
          <Wind size={21} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-extrabold text-slate-900 leading-tight truncate">{ui.title}</h2>
          <p className="text-xs text-slate-500 mt-0.5 truncate">{t('tab_atopic')}</p>
        </div>
        <span className={`text-[11px] font-extrabold px-2.5 py-1 rounded-full border shrink-0 ${miteRisk.badge}`}>
          {miteRisk.label}
        </span>
      </div>

      {/* 兩格極簡切換：室內外環境守護 / 動態塵蟎日曆 */}
      <div className="grid grid-cols-2 gap-1.5 bg-slate-200/70 p-1.5 rounded-2xl">
        <button
          type="button"
          onClick={() => setSubTab('env')}
          className={`py-2.5 rounded-xl text-sm font-extrabold flex items-center justify-center gap-1.5 transition ${
            subTab === 'env' ? 'bg-white text-sky-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Wind size={16} />
          <span>{ui.tabEnv}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('calendar')}
          className={`py-2.5 rounded-xl text-sm font-extrabold flex items-center justify-center gap-1.5 transition ${
            subTab === 'calendar' ? 'bg-white text-teal-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Calendar size={16} />
          <span>{ui.tabCal}</span>
        </button>
      </div>

      {/* ================= 分頁 1：室內外環境守護 ================= */}
      {subTab === 'env' && (
        <div className="space-y-5 animate-[fadeIn_0.25s_ease-out]">
          {/* 1. 戶外即時氣象與外出注意事項 */}
          <div className="bg-white p-5 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Sun size={18} className="text-amber-500" />
                {isZh ? '戶外即時氣象與外出提醒' : 'Live Outdoor Weather & Tips'}
              </h3>
              <button
                type="button"
                disabled={fetchingOutdoor}
                onClick={() => fetchOutdoorEnv(true, true)}
                className="text-xs font-bold px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 transition disabled:opacity-50"
              >
                {fetchingOutdoor ? '...' : (isZh ? '📍 更新定位' : '📍 Refresh')}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-100 text-center">
                <div className="text-[11px] font-bold text-slate-500">{isZh ? '戶外溫度' : 'Temp'}</div>
                <div className="text-2xl font-black text-amber-600 mt-0.5">
                  {outdoor.temp !== null ? `${outdoor.temp}°C` : '--'}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-sky-50/70 border border-sky-100 text-center">
                <div className="text-[11px] font-bold text-slate-500">{isZh ? '戶外濕度' : 'Humidity'}</div>
                <div className="text-2xl font-black text-sky-600 mt-0.5">
                  {outdoor.humidity !== null ? `${outdoor.humidity}%` : '--'}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-100 text-center">
                <div className="text-[11px] font-bold text-slate-500">{isZh ? '空氣品質 AQI' : 'AQI'}</div>
                <div className={`text-2xl font-black mt-0.5 ${outdoor.aqi !== null && outdoor.aqi >= 50 ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {outdoor.aqi !== null ? outdoor.aqi : '--'}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              {outdoorTips.map((tip, idx) => (
                <div key={idx} className="text-xs sm:text-sm font-semibold text-slate-700 bg-slate-50/80 px-3.5 py-2.5 rounded-xl border border-slate-100 leading-relaxed">
                  {tip}
                </div>
              ))}
            </div>
          </div>

          {/* 2. 室內 IoT 感測器＋空氣清淨機聯動 */}
          <div className="bg-white p-5 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wifi size={18} className={iotConnected ? 'text-emerald-500' : 'text-indigo-500'} />
                <h3 className="text-base font-extrabold text-slate-900">
                  {isZh ? '室內 IoT 感測與空氣清淨機聯動' : 'Indoor IoT & Air Purifier'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowIotConfig((v) => !v)}
                className="text-xs font-bold px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition"
              >
                ⚙️ {showIotConfig ? (isZh ? '收合硬體設定' : 'Hide IoT') : (isZh ? '串接 IoT 硬體' : 'IoT Setup')}
              </button>
            </div>

            {/* 可收合的實體 ESP32 / IoT 網址設定區 */}
            {showIotConfig && (
              <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200 space-y-2.5 animate-[fadeIn_0.2s_ease-out]">
                <div className="text-xs font-bold text-slate-600">
                  {isZh ? '選填：填入實體感測器（如 ESP32）回傳 JSON 的網址即可同步真實室內數值' : 'Optional: Connect real ESP32 / IoT JSON endpoint'}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={iotSensorUrl}
                    onChange={(e) => setIotSensorUrl(e.target.value)}
                    placeholder="http://192.168.x.x/sensor  (JSON: temp, humidity, dust)"
                    className="flex-1 bg-white border border-slate-200 px-3 py-2 rounded-xl text-xs outline-none focus:ring-2 focus:ring-sky-400"
                  />
                  <button
                    type="button"
                    disabled={fetchingIot}
                    onClick={() => pullRealIotSensor(true)}
                    className="px-3.5 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold rounded-xl shrink-0 disabled:opacity-50"
                  >
                    {fetchingIot ? '...' : (isZh ? '同步' : 'Sync')}
                  </button>
                </div>
                <input
                  type="text"
                  value={iotPurifierUrl}
                  onChange={(e) => setIotPurifierUrl(e.target.value)}
                  onBlur={() => persistEnvState({ iotSensorUrl: iotSensorUrl.trim(), iotPurifierUrl: iotPurifierUrl.trim() })}
                  placeholder={isZh ? '空氣清淨機聯動 Webhook 網址（選填）' : 'Air purifier webhook URL (optional)'}
                  className="w-full bg-white border border-slate-200 px-3 py-2 rounded-xl text-xs outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>
            )}

            {/* 室內三數值看板 */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="p-3 rounded-2xl bg-slate-50/90 border border-slate-200/70 text-center">
                <div className="text-[11px] font-bold text-slate-500 flex items-center justify-center gap-1">
                  <Thermometer size={12} className="text-amber-500" /> {isZh ? '室內溫度' : 'Indoor Temp'}
                </div>
                <div className="text-2xl font-black text-slate-800 mt-0.5">{indoor.temp}°C</div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50/90 border border-slate-200/70 text-center">
                <div className="text-[11px] font-bold text-slate-500 flex items-center justify-center gap-1">
                  <Droplets size={12} className="text-blue-500" /> {isZh ? '室內濕度' : 'Humidity'}
                </div>
                <div className={`text-2xl font-black mt-0.5 ${indoor.humidity >= 65 ? 'text-rose-600' : 'text-blue-600'}`}>
                  {indoor.humidity}%
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50/90 border border-slate-200/70 text-center">
                <div className="text-[11px] font-bold text-slate-500 flex items-center justify-center gap-1">
                  <Wind size={12} className="text-violet-500" /> {isZh ? '灰塵 PM2.5' : 'Dust PM2.5'}
                </div>
                <div className={`text-2xl font-black mt-0.5 ${indoor.dust >= 35 ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {indoor.dust}
                </div>
              </div>
            </div>

            {/* 展場快速情境模擬鍵（3 顆，一鍵展示聯動效果） */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => applyIndoorPreset({ temp: 24, humidity: 50, dust: 12 }, isZh ? '舒適防敏' : 'Optimal')}
                className="text-xs font-bold px-3 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition"
              >
                🟢 {isZh ? '模擬：舒適防敏' : 'Sim: Optimal'}
              </button>
              <button
                type="button"
                onClick={() => applyIndoorPreset({ temp: 27, humidity: 74, dust: 28 }, isZh ? '潮濕塵蟎' : 'Humid')}
                className="text-xs font-bold px-3 py-1.5 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition"
              >
                🟠 {isZh ? '模擬：潮濕易生塵蟎' : 'Sim: Humid'}
              </button>
              <button
                type="button"
                onClick={() => applyIndoorPreset({ temp: 26, humidity: 68, dust: 62 }, isZh ? '灰塵警報' : 'Dusty')}
                className="text-xs font-bold px-3 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition"
              >
                🔴 {isZh ? '模擬：灰塵空品警報' : 'Sim: Dusty'}
              </button>
            </div>

            {/* 精簡微調滑桿 */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div>
                <div className="flex justify-between text-[11px] font-bold text-slate-500 mb-1">
                  <span>{isZh ? '溫度' : 'Temp'}</span>
                  <span>{indoor.temp}°C</span>
                </div>
                <input
                  type="range" min="15" max="35" value={indoor.temp}
                  onChange={(e) => setIndoor((p) => ({ ...p, temp: Number(e.target.value) }))}
                  className="w-full accent-amber-500"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] font-bold text-slate-500 mb-1">
                  <span>{isZh ? '濕度' : 'Humidity'}</span>
                  <span>{indoor.humidity}%</span>
                </div>
                <input
                  type="range" min="25" max="90" value={indoor.humidity}
                  onChange={(e) => setIndoor((p) => ({ ...p, humidity: Number(e.target.value) }))}
                  className="w-full accent-blue-500"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] font-bold text-slate-500 mb-1">
                  <span>{isZh ? '灰塵 PM2.5' : 'PM2.5'}</span>
                  <span>{indoor.dust} µg/m³</span>
                </div>
                <input
                  type="range" min="0" max="120" value={indoor.dust}
                  onChange={(e) => setIndoor((p) => ({ ...p, dust: Number(e.target.value) }))}
                  className="w-full accent-violet-500"
                />
              </div>
            </div>

            {/* 空氣清淨機智慧聯動控制條 */}
            <div className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 transition ${
              purifierActive ? 'bg-teal-50/70 border-teal-200' : 'bg-slate-50/80 border-slate-200/80'
            }`}>
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 transition ${
                  purifierActive ? 'bg-teal-600 text-white shadow-md animate-pulse' : 'bg-slate-200 text-slate-500'
                }`}>
                  <Wind size={22} />
                </div>
                <div className="min-w-0">
                  <div className="font-extrabold text-sm text-slate-900">
                    {isZh ? '智慧空氣清淨機聯動' : 'Smart Air Purifier Link'}
                  </div>
                  <div className={`text-xs font-bold mt-0.5 ${purifierActive ? 'text-teal-700' : 'text-slate-500'}`}>
                    ● {purifierModeText}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const nextAuto = !autoPurifier;
                    setAutoPurifier(nextAuto);
                    persistEnvState({ autoPurifier: nextAuto });
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition ${
                    autoPurifier
                      ? 'bg-teal-600 text-white border-teal-600'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  {autoPurifier ? (isZh ? '✓ 自動聯動' : '✓ Auto') : (isZh ? '自動聯動' : 'Auto')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextOn = !manualPurifierOn;
                    setManualPurifierOn(nextOn);
                    persistEnvState({ manualPurifierOn: nextOn });
                    triggerPurifierWebhook(nextOn);
                    showToast(nextOn ? (isZh ? '💨 已開啟空氣清淨機' : '💨 Purifier turned ON') : (isZh ? '已切換為待機' : 'Purifier standby'));
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border flex items-center gap-1 transition ${
                    manualPurifierOn
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  <Power size={13} />
                  <span>{manualPurifierOn ? 'ON' : 'OFF'}</span>
                </button>
              </div>
            </div>

            {/* 綜合居家通風與環境照護建議 */}
            <div className={`p-3.5 rounded-2xl border text-xs sm:text-sm font-bold leading-relaxed ${ventilationAdvice.tone}`}>
              {ventilationAdvice.text}
            </div>

            <button
              type="button"
              onClick={shareEnvSummary}
              className="w-full py-3 bg-[#06C755] hover:bg-[#05b34c] text-white font-bold rounded-2xl shadow-sm flex items-center justify-center gap-2 text-sm transition"
            >
              <Share2 size={16} /> {t('send_line')}
            </button>
          </div>
        </div>
      )}

      {/* ================= 分頁 2：動態塵蟎日曆 ================= */}
      {subTab === 'calendar' && (
        <div className="space-y-5 animate-[fadeIn_0.25s_ease-out]">
          {/* 動態防蟎狀態橫幅 */}
          <div className="bg-white p-5 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-lg">🛡️</span>
                <h3 className="text-base font-extrabold text-slate-900">
                  {isZh ? '依室內環境動態調整之塵蟎風險' : 'Environment-Driven Dust Mite Risk'}
                </h3>
              </div>
              <span className={`text-xs font-extrabold px-3 py-1 rounded-full border ${miteRisk.badge}`}>
                {miteRisk.label}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{miteRisk.hint}</p>
            <div className="text-[11px] font-bold text-slate-400">
              {isZh
                ? `目前室內參考值：${indoor.temp}°C · 濕度 ${indoor.humidity}% · PM2.5 ${indoor.dust}`
                : `Current indoor: ${indoor.temp}°C · ${indoor.humidity}% · PM2.5 ${indoor.dust}`}
            </div>
          </div>

          {/* 極簡 4 項居家防蟎與通風打卡清單 */}
          <div className="bg-white p-5 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-3">
            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <CheckCircle size={18} className="text-teal-600" />
              {isZh ? '寢具清潔與通風提醒' : 'Cleaning & Ventilation Reminders'}
            </h3>

            {loadingCloud ? (
              <div className="py-6 text-center text-sm text-slate-400 font-bold animate-pulse">Loading...</div>
            ) : (
              <div className="space-y-2.5">
                {CARE_TASKS.map((task) => {
                  const arr = cleanLogs[task.key] || [];
                  const lastTs = arr.length > 0 ? arr[arr.length - 1] : null;
                  const daysSince = lastTs ? Math.floor((Date.now() - lastTs) / 86400000) : null;
                  const remain = daysSince !== null ? task.targetDays - daysSince : null;
                  const doneToday = lastTs !== null && getDateKey(lastTs) === todayKey;
                  const isDue = remain === null || remain <= 0;
                  const shortened = task.targetDays < task.baseDays;

                  return (
                    <div
                      key={task.key}
                      className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 transition ${
                        doneToday
                          ? 'bg-emerald-50/70 border-emerald-200'
                          : isDue
                          ? 'bg-rose-50/50 border-rose-200/80'
                          : 'bg-slate-50/80 border-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-2xl shrink-0">{task.icon}</span>
                        <div className="min-w-0">
                          <div className="font-extrabold text-sm sm:text-base text-slate-900 truncate">
                            {task.label}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] font-bold">
                            {doneToday ? (
                              <span className="text-emerald-700">✓ {isZh ? '今日已完成' : 'Done today'}</span>
                            ) : remain === null ? (
                              <span className="text-rose-600">{isZh ? '尚未紀錄，建議安排清潔' : 'Not logged yet'}</span>
                            ) : remain <= 0 ? (
                              <span className="text-rose-600">
                                {isZh ? `已到期${Math.abs(remain) > 0 ? `（逾 ${Math.abs(remain)} 天）` : ''}，建議清洗` : 'Due for cleaning'}
                              </span>
                            ) : (
                              <span className="text-teal-700">
                                {isZh ? `距離下次尚餘 ${remain} 天` : `${remain}d remaining`}
                              </span>
                            )}
                            {shortened && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px]">
                                {isZh ? `潮濕縮短為 ${task.targetDays} 天` : `Shortened: ${task.targetDays}d`}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleLogCleanTask(task)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-extrabold shrink-0 transition active:scale-95 ${
                          doneToday
                            ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                            : 'bg-teal-600 hover:bg-teal-700 text-white shadow-sm'
                        }`}
                      >
                        {doneToday ? (isZh ? '✓ 已打卡' : '✓ Done') : (isZh ? '今日完成' : 'Log Done')}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 本月防蟎清潔小月曆 */}
          <div className="bg-white p-5 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Calendar size={18} className="text-teal-600" />
                {isZh ? `${calYear} 年 ${calMonth + 1} 月 清潔通風月曆` : `${calYear}-${String(calMonth + 1).padStart(2, '0')} Care Calendar`}
              </h3>
              <span className="text-[11px] font-bold text-emerald-700">
                ● {isZh ? '有防蟎打卡' : 'Logged'}
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1.5 text-center">
              {weekLabels.map((w, i) => (
                <div key={i} className="text-[11px] font-extrabold text-slate-400 py-1">{w}</div>
              ))}
              {Array.from({ length: firstDayOfWeek }).map((_, idx) => (
                <div key={`pad-${idx}`} />
              ))}
              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const dayNum = idx + 1;
                const dKey = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                const isToday = dKey === todayKey;
                const hasLog = activeDaySet.has(dKey);
                return (
                  <div
                    key={dKey}
                    className={`h-9 rounded-xl flex flex-col items-center justify-center text-xs font-bold relative border transition ${
                      isToday
                        ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                        : hasLog
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-slate-50/70 text-slate-600 border-transparent'
                    }`}
                  >
                    <span>{dayNum}</span>
                    {hasLog && (
                      <span className={`w-1.5 h-1.5 rounded-full absolute bottom-1 ${isToday ? 'bg-amber-300' : 'bg-emerald-500'}`} />
                    )}
                  </div>
                );
              })}
            </div>

            <div className="p-3 rounded-2xl bg-slate-50/80 border border-slate-200/80 text-xs text-slate-500 flex items-start gap-2">
              <AlertCircle size={15} className="text-slate-400 shrink-0 mt-0.5" />
              <span>{ui.disclaimer}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* 📈 異位性皮膚炎專屬模組 6：關鍵因子分析與趨勢預測（線性迴歸趨勢＋跨模組因子排行＋回診摘要 PDF） */
const ADF6InsightsView = () => {
  const {
    baseUser, appUser, db, appId, profile, lang, t,
    setView, setActiveTab, showToast, addExp, handleSendToLine
  } = useAppContext();

  const isZh = lang.startsWith('zh');

  const ui = {
    title: t('ad_m6_title'),
    tabTrend: isZh ? '趨勢預測與因子' : 'Forecast & Factors',
    tabSummary: isZh ? '醫師回診摘要' : 'Doctor Summary',
    insufficientTitle: isZh ? '尚無法判斷' : 'Unable to Determine Yet',
    disclaimer: isZh
      ? '醫療界線聲明：本頁之線性迴歸趨勢線、反覆出現因子排行與 AI 回診摘要皆為長期居家紀錄之統計整理與參考推估，不構成醫療診斷、不直接判定過敏原，亦不取代專業皮膚科醫師評估。'
      : 'Medical Boundary Notice: Linear regression trends, recurring factor rankings, and AI visit summaries are for home tracking and doctor consultation reference only, and do not constitute medical diagnosis.'
  };

  const [subTab, setSubTab] = useState('trend'); // 'trend' | 'summary'
  const [rangeDays, setRangeDays] = useState(14); // 7 | 14 | 0 (0 = all)
  const [demoMode, setDemoMode] = useState(false);
  const [loadingAll, setLoadingAll] = useState(false);

  // 真實跨模組雲端資料
  const [rawData, setRawData] = useState({
    poscorad: [],
    flares: [],
    footprints: [],
    treatments: []
  });

  // AI 回診重點整理
  const [aiBriefing, setAiBriefing] = useState('');
  const [isGenAI, setIsGenAI] = useState(false);

  // 一次讀取模組 1、2、3 全部資料
  useEffect(() => {
    if (!baseUser || !appUser) return;
    let mounted = true;
    setLoadingAll(true);
    Promise.all([
      getDocs(query(collection(db, 'artifacts', appId, 'public', 'data', 'ad_poscorad'))).catch(() => ({ docs: [] })),
      getDocs(query(collection(db, 'artifacts', appId, 'public', 'data', 'ad_flares'))).catch(() => ({ docs: [] })),
      getDocs(query(collection(db, 'artifacts', appId, 'public', 'data', 'ad_footprints'))).catch(() => ({ docs: [] })),
      getDocs(query(collection(db, 'artifacts', appId, 'public', 'data', 'ad_treatments'))).catch(() => ({ docs: [] }))
    ])
      .then(([scSnap, flSnap, fpSnap, txSnap]) => {
        if (!mounted) return;
        const pickUser = (snap) =>
          (snap.docs || [])
            .map((d) => ({ id: d.id, ...d.data() }))
            .filter((d) => d.username === appUser)
            .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));

        setRawData({
          poscorad: pickUser(scSnap),
          flares: pickUser(flSnap),
          footprints: pickUser(fpSnap),
          treatments: pickUser(txSnap)
        });
      })
      .finally(() => {
        if (mounted) setLoadingAll(false);
      });
    return () => { mounted = false; };
  }, [baseUser, appUser, db, appId]);

  // 展場展示用 14 天模擬資料（不寫入 Firestore，隨時可切回真實紀錄）
  const demoDataset = (() => {
    const now = Date.now();
    const dayMs = 86400000;
    const poscorad = [
      { id: 'd1', timestamp: now - 13 * dayMs, totalScore: 46, areaA: 18, itchC: 7, sleepC: 6, zoneNames: [isZh ? '左手臂前' : 'L. Arm', isZh ? '右腿後／膝窩' : 'R. Knee'] },
      { id: 'd2', timestamp: now - 10 * dayMs, totalScore: 42, areaA: 15, itchC: 6, sleepC: 5, zoneNames: [isZh ? '左手臂前' : 'L. Arm', isZh ? '臉／頸前' : 'Face/Neck'] },
      { id: 'd3', timestamp: now - 7 * dayMs, totalScore: 35, areaA: 13.5, itchC: 5, sleepC: 4, zoneNames: [isZh ? '左手臂前' : 'L. Arm'] },
      { id: 'd4', timestamp: now - 4 * dayMs, totalScore: 29, areaA: 9, itchC: 4, sleepC: 3, zoneNames: [isZh ? '右手臂前' : 'R. Arm'] },
      { id: 'd5', timestamp: now - 1 * dayMs, totalScore: 23, areaA: 9, itchC: 3, sleepC: 2, zoneNames: [isZh ? '左手臂前' : 'L. Arm'] }
    ];
    const flares = [
      { id: 'df1', timestamp: now - 12 * dayMs, itchLevel: 8, painLevel: 4, bodyParts: [isZh ? '左手肘內側' : 'L. Inner Elbow', isZh ? '頸部／耳後' : 'Neck'], skinChanges: [isZh ? '紅斑泛紅' : 'Redness', isZh ? '乾燥脫屑' : 'Dryness'], env: { temp: 30, humidity: 78, aqi: 55 } },
      { id: 'df2', timestamp: now - 9 * dayMs, itchLevel: 7, painLevel: 3, bodyParts: [isZh ? '左手肘內側' : 'L. Inner Elbow', isZh ? '右膝窩' : 'R. Behind Knee'], skinChanges: [isZh ? '紅斑泛紅' : 'Redness', isZh ? '抓痕破皮' : 'Scratch'], env: { temp: 29, humidity: 75, aqi: 42 } },
      { id: 'df3', timestamp: now - 5 * dayMs, itchLevel: 5, painLevel: 2, bodyParts: [isZh ? '左手肘內側' : 'L. Inner Elbow'], skinChanges: [isZh ? '乾燥脫屑' : 'Dryness'], env: { temp: 28, humidity: 72, aqi: 38 } },
      { id: 'df4', timestamp: now - 2 * dayMs, itchLevel: 4, painLevel: 1, bodyParts: [isZh ? '右手肘內側' : 'R. Inner Elbow'], skinChanges: [isZh ? '乾燥脫屑' : 'Dryness'], env: { temp: 25, humidity: 58, aqi: 26 } }
    ];
    const footprints = [
      { id: 'dp1', timestamp: now - 12 * dayMs - 3600000 * 3, place: isZh ? '餐廳' : 'Restaurant', diet: isZh ? '海鮮義大利麵' : 'Seafood Pasta', matchedFlags: [isZh ? '海鮮甲殼類' : 'Seafood'], env: { temp: 30, humidity: 78, aqi: 55 }, hasFlare: true, itchLevel: 8 },
      { id: 'dp2', timestamp: now - 9 * dayMs - 3600000 * 2, place: isZh ? '戶外' : 'Outdoor Park', diet: isZh ? '鮮奶茶、炸雞' : 'Milk Tea, Fried Chicken', matchedFlags: [isZh ? '牛奶乳製品' : 'Dairy', isZh ? '辛辣油炸' : 'Fried'], env: { temp: 29, humidity: 75, aqi: 42 }, hasFlare: true, itchLevel: 7 },
      { id: 'dp3', timestamp: now - 5 * dayMs - 3600000 * 4, place: isZh ? '餐廳' : 'Restaurant', diet: isZh ? '鮮蝦炒飯' : 'Shrimp Rice', matchedFlags: [isZh ? '海鮮甲殼類' : 'Seafood'], env: { temp: 29, humidity: 73, aqi: 38 }, hasFlare: true, itchLevel: 5 },
      { id: 'dp4', timestamp: now - 2 * dayMs - 3600000 * 2, place: isZh ? '居家' : 'Home', diet: isZh ? '清蒸魚、青菜' : 'Steamed Fish', matchedFlags: [], env: { temp: 25, humidity: 56, aqi: 24 }, hasFlare: false, itchLevel: 0 }
    ];
    const treatments = [
      { id: 'dt1', timestamp: now - 12 * dayMs, category: 'med', name: isZh ? '類固醇藥膏' : 'Steroid Ointment', form: isZh ? '藥膏' : 'Ointment', bodyPart: isZh ? '手肘／膝窩' : 'Elbows/Knees', feeling: 'much_better' },
      { id: 'dt2', timestamp: now - 9 * dayMs, category: 'care', name: isZh ? '冰敷' : 'Ice Pack', form: isZh ? '物理／照護處置' : 'Care', bodyPart: isZh ? '患部局部' : 'Affected Spot', feeling: 'much_better' },
      { id: 'dt3', timestamp: now - 6 * dayMs, category: 'med', name: isZh ? '保濕修護乳液' : 'Moisturizer', form: isZh ? '乳液' : 'Lotion', bodyPart: isZh ? '全身' : 'Full Body', feeling: 'much_better' },
      { id: 'dt4', timestamp: now - 3 * dayMs, category: 'care', name: isZh ? '濕敷保濕' : 'Wet Wrap', form: isZh ? '物理／照護處置' : 'Care', bodyPart: isZh ? '手肘／膝窩' : 'Elbows/Knees', feeling: 'slightly_better' },
      { id: 'dt5', timestamp: now - 1 * dayMs, category: 'med', name: isZh ? '保濕修護乳液' : 'Moisturizer', form: isZh ? '乳液' : 'Lotion', bodyPart: isZh ? '全身' : 'Full Body', feeling: 'much_better' }
    ];
    return { poscorad, flares, footprints, treatments };
  })();

  const activeSource = demoMode ? demoDataset : rawData;

  // 依時間區間過濾（7天 / 14天 / 全部）
  const cutoffMs = rangeDays > 0 ? Date.now() - rangeDays * 86400000 : 0;
  const inRange = (arr) => arr.filter((item) => (item.timestamp || 0) >= cutoffMs);

  const fPoscorad = inRange(activeSource.poscorad);
  const fFlares = inRange(activeSource.flares);
  const fFootprints = inRange(activeSource.footprints);
  const fTreatments = inRange(activeSource.treatments);

  // ================= 1. 線性迴歸 (OLS) 趨勢預測運算 =================
  // 優先使用 Po-SCORAD（>=3 筆）；若不足但發作快照 >=3 筆，則以發作癢感指數（0–10）作為趨勢指標
  const useScoradSeries = fPoscorad.length >= 3;
  const useFlareFallback = !useScoradSeries && fFlares.length >= 3;
  const hasTrendEnough = useScoradSeries || useFlareFallback;
  const metricMax = useScoradSeries ? 103 : 10;
  const metricLabel = useScoradSeries
    ? 'Po-SCORAD (0–103)'
    : isZh ? '發作癢感指數 (0–10)' : 'Flare Itch Score (0–10)';

  const regressionResult = (() => {
    if (!hasTrendEnough) return null;
    const rawPts = useScoradSeries
      ? fPoscorad.map((p) => ({ ts: p.timestamp || Date.now(), y: Number(p.totalScore ?? 0) }))
      : fFlares.map((f) => ({ ts: f.timestamp || Date.now(), y: Number(f.itchLevel ?? 0) }));

    const sorted = [...rawPts].sort((a, b) => a.ts - b.ts);
    const t0 = sorted[0].ts;
    // x 軸以「天」為單位（若同日多筆，仍保留細微時間間隔避免分母為 0）
    const pts = sorted.map((p, idx) => ({
      x: (p.ts - t0) / 86400000 + idx * 0.0001,
      y: p.y,
      ts: p.ts
    }));

    const n = pts.length;
    const sumX = pts.reduce((s, p) => s + p.x, 0);
    const sumY = pts.reduce((s, p) => s + p.y, 0);
    const meanX = sumX / n;
    const meanY = sumY / n;

    let num = 0;
    let den = 0;
    pts.forEach((p) => {
      num += (p.x - meanX) * (p.y - meanY);
      den += (p.x - meanX) * (p.x - meanX);
    });

    const slope = den > 1e-6 ? num / den : 0; // 每日變化斜率
    const intercept = meanY - slope * meanX;

    // 計算決定係數 R²
    let ssTot = 0;
    let ssRes = 0;
    pts.forEach((p) => {
      const pred = intercept + slope * p.x;
      ssTot += (p.y - meanY) * (p.y - meanY);
      ssRes += (p.y - pred) * (p.y - pred);
    });
    const r2 = ssTot > 1e-6 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 0;

    const clamp = (v) => Math.round(Math.max(0, Math.min(metricMax, v)) * 10) / 10;
    const fmtDate = (ms) => {
      const d = new Date(ms);
      return `${d.getMonth() + 1}/${d.getDate()}`;
    };

    // 歷史實際點 + 迴歸擬合線
    const chartPoints = pts.map((p) => ({
      date: fmtDate(p.ts),
      actual: Math.round(p.y * 10) / 10,
      trend: clamp(intercept + slope * p.x),
      forecast: null
    }));

    // 讓最後一個實際點銜接未來預測線
    const lastPt = pts[pts.length - 1];
    chartPoints[chartPoints.length - 1].forecast = chartPoints[chartPoints.length - 1].trend;

    // 往後推估未來 3 天
    for (let d = 1; d <= 3; d += 1) {
      const futureTs = lastPt.ts + d * 86400000;
      const futureX = lastPt.x + d;
      chartPoints.push({
        date: `+${d}${isZh ? '日' : 'd'}`,
        actual: null,
        trend: null,
        forecast: clamp(intercept + slope * futureX)
      });
    }

    const next3Val = chartPoints[chartPoints.length - 1].forecast;
    const slopeThreshold = useScoradSeries ? 0.4 : 0.08;
    const direction =
      slope <= -slopeThreshold ? 'improving' : slope >= slopeThreshold ? 'worsening' : 'stable';

    return {
      chartPoints,
      slope: Math.round(slope * 100) / 100,
      r2: Math.round(r2 * 100),
      latestVal: Math.round(lastPt.y * 10) / 10,
      avgVal: Math.round(meanY * 10) / 10,
      next3Val,
      direction,
      count: n
    };
  })();

  // ================= 2. 跨模組關鍵因子排行（誘因線索＋有效處置） =================
  const flareLinkedFootprints = fFootprints.filter((rec) => {
    if (rec.hasFlare) return true;
    const rTs = rec.timestamp || 0;
    return fFlares.some((fl) => {
      const diff = (fl.timestamp || 0) - rTs;
      return diff >= 0 && diff <= 86400000;
    });
  });

  const totalFactorSamples = flareLinkedFootprints.length + fFlares.length;
  const hasFactorEnough = totalFactorSamples >= 3;

  const keyFactors = (() => {
    if (!hasFactorEnough) return [];
    const counts = {};
    const bump = (name, category) => {
      const clean = (name || '').trim();
      if (!clean || clean === '未填寫地點' || clean === 'Unspecified') return;
      const key = `${category}:${clean}`;
      if (!counts[key]) counts[key] = { name: clean, category, count: 0 };
      counts[key].count += 1;
    };

    flareLinkedFootprints.forEach((fp) => {
      bump(fp.place, isZh ? '場所' : 'Place');
      (fp.matchedFlags || []).forEach((fl) => bump(fl, isZh ? '飲食關注' : 'Diet Flag'));
      if (fp.diet && (!fp.matchedFlags || fp.matchedFlags.length === 0)) {
        fp.diet.split(/[,，、+\n]+/).map((s) => s.trim()).filter(Boolean).slice(0, 2).forEach((food) => bump(food, isZh ? '飲食' : 'Diet'));
      }
      if (fp.env?.humidity >= 70) bump(isZh ? '高濕悶熱 (≥70%)' : 'High Humidity (≥70%)', isZh ? '環境' : 'Env');
      if (fp.env?.temp >= 28) bump(isZh ? '偏高氣溫 (≥28°C)' : 'High Temp (≥28°C)', isZh ? '環境' : 'Env');
      if (fp.env?.aqi >= 50) bump(isZh ? '空品偏弱 (AQI≥50)' : 'Elevated AQI', isZh ? '環境' : 'Env');
    });

    fFlares.forEach((fl) => {
      if (fl.env?.humidity >= 70) bump(isZh ? '高濕悶熱 (≥70%)' : 'High Humidity (≥70%)', isZh ? '環境' : 'Env');
      if (fl.env?.temp >= 28) bump(isZh ? '偏高氣溫 (≥28°C)' : 'High Temp (≥28°C)', isZh ? '環境' : 'Env');
      if (fl.env?.aqi >= 50) bump(isZh ? '空品偏弱 (AQI≥50)' : 'Elevated AQI', isZh ? '環境' : 'Env');
    });

    return Object.values(counts)
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  })();

  // 最常發作部位統計
  const topBodyParts = Object.values(
    fFlares
      .flatMap((fl) => fl.bodyParts || [])
      .reduce((acc, part) => {
        if (!acc[part]) acc[part] = { name: part, count: 0 };
        acc[part].count += 1;
        return acc;
      }, {})
  )
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);

  // 最有幫助的用藥／非藥物處置統計
  const helpfulTreatments = Object.values(
    fTreatments
      .filter((tx) => tx.feeling === 'much_better' || tx.feeling === 'slightly_better')
      .reduce((acc, tx) => {
        const key = tx.name;
        if (!acc[key]) acc[key] = { name: key, category: tx.category, count: 0 };
        acc[key].count += 1;
        return acc;
      }, {})
  )
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);

  const avgFlareItch = fFlares.length > 0
    ? (fFlares.reduce((s, f) => s + Number(f.itchLevel || 0), 0) / fFlares.length).toFixed(1)
    : '--';
  const avgFlarePain = fFlares.length > 0
    ? (fFlares.reduce((s, f) => s + Number(f.painLevel || 0), 0) / fFlares.length).toFixed(1)
    : '--';
  const steroidDaysCount = new Set(
    fTreatments
      .filter((tx) => tx.category === 'med' && /類固醇|steroid/i.test(tx.name || ''))
      .map((tx) => new Date(tx.timestamp).toISOString().slice(0, 10))
  ).size;

  const profileRegularMeds = Array.from(new Set([
    ...(Array.isArray(profile?.adRegularMeds) ? profile.adRegularMeds : []),
    ...(profile?.adRegularMedsCustom || '').split(/[,，、]+/).map((s) => s.trim()).filter(Boolean)
  ]));
  const profileFrequentAreas = Array.from(new Set([
    ...(Array.isArray(profile?.adFrequentAreas) ? profile.adFrequentAreas : []),
    ...(profile?.adFrequentAreasCustom || '').split(/[,，、]+/).map((s) => s.trim()).filter(Boolean)
  ]));

  // ================= 3. AI 醫師回診重點整理 =================
  const generateAIBriefing = async () => {
    if (!hasTrendEnough && !hasFactorEnough && fTreatments.length === 0) {
      showToast(isZh ? '紀錄尚少，請先累積幾筆紀錄或開啟範例展示！' : 'Not enough records yet!', 'error');
      return;
    }
    setIsGenAI(true);
    setAiBriefing('');
    const prompt = `You are a clinical visit preparation assistant for "異起舒膚｜DermaCare" (Atopic Dermatitis home care app).
Organize the patient's recent home logs into a concise, structured briefing that parents/patients can read directly to their dermatologist in 60 seconds.
Period: ${rangeDays > 0 ? `Last ${rangeDays} days` : 'All time'} ${demoMode ? '(Demo Dataset)' : ''}.
Data Summary:
- Po-SCORAD records: ${fPoscorad.length}, Trend: ${regressionResult ? `${metricLabel}, latest ${regressionResult.latestVal}, slope ${regressionResult.slope}/day (${regressionResult.direction}), 3-day projection ${regressionResult.next3Val}` : 'Insufficient (<3 records, 尚無法判斷)'}
- Flare snapshots: ${fFlares.length} (Avg Itch: ${avgFlareItch}/10, Avg Pain: ${avgFlarePain}/10, Top Areas: ${topBodyParts.map((b) => b.name).join(', ') || 'None'})
- Recurring Co-occurring Clues: ${hasFactorEnough ? keyFactors.map((k) => `[${k.category}] ${k.name} x${k.count}`).join('; ') : 'Insufficient (<3 records, 尚無法判斷)'}
- Treatments & Relief: ${fTreatments.length} logs (Steroid days: ${steroidDaysCount}; Most helpful: ${helpfulTreatments.map((h) => `${h.name} x${h.count}`).join(', ') || 'None'})
- Profile Baseline Regular Meds & Moisturizers: ${profileRegularMeds.join(', ') || 'Not specified'}
- Profile Baseline Frequent Areas: ${profileFrequentAreas.join(', ') || 'Not specified'}

CRITICAL MEDICAL BOUNDARY RULES:
1. NEVER diagnose a disease, never declare a "true allergen", and never instruct changing prescribed medication doses.
2. Clearly state "尚無法判斷" for any dimension lacking sufficient records.
3. Reply strictly in ${lang} with clear bullet points:
1. 📈【近期膚況與分數趨勢】
2. 🔍【反覆出現的生活與環境線索】
3. 💊【用藥與居家舒緩回饋】
4. 🩺【本次回診建議詢問醫師的 3 個問題】`;

    try {
      const reply = await callGemini(prompt);
      setAiBriefing(reply);
      addExp(10);
    } catch (e) {
      showToast(e.message || (isZh ? 'AI 整理失敗，請重試' : 'AI generation failed'), 'error');
    }
    setIsGenAI(false);
  };

  // ================= 4. 列印 / 另存 A4 醫師回診摘要 PDF =================
  const escapeHtml = (str) => String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  const handlePrintDoctorSummary = () => {
    const generatedTime = new Date().toLocaleString(isZh ? 'zh-TW' : 'en-US', {
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
    });
    const periodText = rangeDays > 0 ? (isZh ? `近 ${rangeDays} 天` : `Last ${rangeDays} days`) : (isZh ? '全部紀錄' : 'All Records');
    const dirLabel = !regressionResult
      ? ui.insufficientTitle
      : regressionResult.direction === 'improving'
      ? (isZh ? '改善趨勢' : 'Improving')
      : regressionResult.direction === 'worsening'
      ? (isZh ? '上升警戒趨勢' : 'Worsening')
      : (isZh ? '平穩趨勢' : 'Stable');

    const factorsHtml = hasFactorEnough && keyFactors.length > 0
      ? keyFactors.map((kf) => `<li><strong>[${escapeHtml(kf.category)}]</strong> ${escapeHtml(kf.name)} — ${kf.count} ${isZh ? '次共現' : 'co-occurrences'}</li>`).join('')
      : `<li style="color:#64748b;">${escapeHtml(ui.insufficientTitle)}（${isZh ? '需累積至少 3 筆發作關聯紀錄' : 'Needs at least 3 flare-linked records'}）</li>`;

    const helpfulHtml = helpfulTreatments.length > 0
      ? helpfulTreatments.map((ht) => `<li>${escapeHtml(ht.name)}（${ht.count} ${isZh ? '次回饋改善' : 'x improved'}）</li>`).join('')
      : `<li style="color:#64748b;">${isZh ? '尚無用藥或處置紀錄' : 'No treatment logs yet'}</li>`;

    const htmlContent = `<!DOCTYPE html>
<html lang="${isZh ? 'zh-Hant' : 'en'}">
<head>
  <meta charset="UTF-8" />
  <title>異起舒膚｜DermaCare - ${escapeHtml(ui.tabSummary)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft JhengHei", "Noto Sans TC", sans-serif; color: #0f172a; background: #fff; margin: 0; padding: 12px; font-size: 13px; line-height: 1.6; }
    .header { display: flex; justify-content: space-between; border-bottom: 2.5px solid #4f46e5; padding-bottom: 10px; margin-bottom: 16px; }
    .brand { font-size: 11px; font-weight: 800; color: #4f46e5; letter-spacing: 0.06em; }
    .title { font-size: 20px; font-weight: 800; margin: 4px 0 0; }
    .meta { text-align: right; font-size: 11px; color: #475569; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 16px; }
    .kpi { border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px; text-align: center; background: #f8fafc; }
    .kpi-lbl { font-size: 11px; color: #64748b; font-weight: 700; }
    .kpi-val { font-size: 18px; font-weight: 900; color: #0f172a; margin-top: 2px; }
    .sec { margin-bottom: 14px; page-break-inside: avoid; }
    .sec-title { font-size: 13.5px; font-weight: 800; background: #eef2ff; border-left: 4px solid #4f46e5; padding: 6px 10px; border-radius: 4px; margin-bottom: 8px; }
    ul { margin: 4px 0; padding-left: 20px; }
    .ai-box { padding: 12px; border: 1px solid #c7d2fe; background: #f5f3ff; border-radius: 8px; white-space: pre-wrap; font-size: 12.5px; }
    .footer { margin-top: 18px; padding-top: 10px; border-top: 1px solid #cbd5e1; font-size: 11px; color: #64748b; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">異起舒膚｜DERMACARE ATOPIC DERMATITIS SUMMARY</div>
      <div class="title">${isZh ? '異位性皮膚炎回診摘要與趨勢報告' : 'Atopic Dermatitis Clinical Visit Summary'}</div>
    </div>
    <div class="meta">
      <div><strong>${isZh ? '帳號' : 'ID'}:</strong> ${escapeHtml(profile?.username || appUser || '-')}</div>
      <div><strong>${isZh ? '統計區間' : 'Period'}:</strong> ${escapeHtml(periodText)}${demoMode ? ' (DEMO)' : ''}</div>
      <div><strong>${isZh ? '產出時間' : 'Generated'}:</strong> ${escapeHtml(generatedTime)}</div>
    </div>
  </div>

  <div class="grid">
    <div class="kpi"><div class="kpi-lbl">${isZh ? '趨勢方向' : 'Trend'}</div><div class="kpi-val">${escapeHtml(dirLabel)}</div></div>
    <div class="kpi"><div class="kpi-lbl">${isZh ? '最新分數' : 'Latest'}</div><div class="kpi-val">${regressionResult ? regressionResult.latestVal : '--'}</div></div>
    <div class="kpi"><div class="kpi-lbl">${isZh ? '發作快照次數' : 'Flares'}</div><div class="kpi-val">${fFlares.length}</div></div>
    <div class="kpi"><div class="kpi-lbl">${isZh ? '平均癢／痛' : 'Avg Itch/Pain'}</div><div class="kpi-val">${avgFlareItch} / ${avgFlarePain}</div></div>
  </div>

  <div class="sec">
    <div class="sec-title">1. ${isZh ? '線性迴歸趨勢推估' : 'Linear Regression Trend Forecast'}</div>
    <p>${regressionResult
      ? (isZh
        ? `評估指標：${metricLabel}（共 ${regressionResult.count} 筆）｜平均 ${regressionResult.avgVal}｜每日斜率 ${regressionResult.slope > 0 ? '+' : ''}${regressionResult.slope}｜未來 3 日推估值：${regressionResult.next3Val}（擬合度 R² = ${regressionResult.r2}%）`
        : `Metric: ${metricLabel} (n=${regressionResult.count}) | Avg: ${regressionResult.avgVal} | Slope: ${regressionResult.slope}/day | 3-day projection: ${regressionResult.next3Val} (R²=${regressionResult.r2}%)`)
      : escapeHtml(ui.insufficientTitle)}</p>
  </div>

  <div class="sec">
    <div class="sec-title">2. ${isZh ? '反覆出現之生活與環境線索（非過敏原確診）' : 'Recurring Co-occurring Trigger Clues'}</div>
    <ul>${factorsHtml}</ul>
    ${topBodyParts.length > 0 ? `<p><strong>${isZh ? '近期好發部位' : 'Recent Flare Areas'}：</strong>${escapeHtml(topBodyParts.map((b) => `${b.name}(${b.count})`).join('、'))}</p>` : ''}
    ${profileFrequentAreas.length > 0 ? `<p><strong>${isZh ? '檔案常發作部位' : 'Profile Frequent Areas'}：</strong>${escapeHtml(profileFrequentAreas.join('、'))}</p>` : ''}
  </div>

  <div class="sec">
    <div class="sec-title">3. ${isZh ? '用藥與非藥物處置回饋' : 'Medication & Care Feedback'}</div>
    ${profileRegularMeds.length > 0 ? `<p><strong>${isZh ? '常規處方藥膏與保濕品' : 'Regular Meds & Moisturizers'}：</strong>${escapeHtml(profileRegularMeds.join('、'))}</p>` : ''}
    <p><strong>${isZh ? '統計期間總處置次數' : 'Total Logs'}：</strong>${fTreatments.length} ｜ <strong>${isZh ? '類固醇記錄天數' : 'Steroid Days'}：</strong>${steroidDaysCount}</p>
    <ul>${helpfulHtml}</ul>
  </div>

  ${aiBriefing ? `<div class="sec"><div class="sec-title">4. ${isZh ? 'AI 回診口述重點整理' : 'AI Doctor Consultation Briefing'}</div><div class="ai-box">${escapeHtml(aiBriefing)}</div></div>` : ''}

  <div class="footer">${escapeHtml(ui.disclaimer)}</div>
</body>
</html>`;

    const printWin = window.open('', '_blank', 'width=900,height=1000');
    if (printWin) {
      printWin.document.open();
      printWin.document.write(htmlContent);
      printWin.document.close();
      setTimeout(() => { printWin.focus(); printWin.print(); }, 250);
    } else {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);
      iframe.contentWindow.document.open();
      iframe.contentWindow.document.write(htmlContent);
      iframe.contentWindow.document.close();
      setTimeout(() => {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
        setTimeout(() => document.body.removeChild(iframe), 1500);
      }, 250);
    }
  };

  const shareSummaryToLine = () => {
    const trendTxt = regressionResult
      ? `${metricLabel} 最新 ${regressionResult.latestVal}（斜率 ${regressionResult.slope > 0 ? '+' : ''}${regressionResult.slope}/日，未來 3 日推估 ${regressionResult.next3Val}）`
      : ui.insufficientTitle;
    const factorTxt = hasFactorEnough && keyFactors.length > 0
      ? keyFactors.slice(0, 4).map((k) => `${k.name}(×${k.count})`).join('、')
      : ui.insufficientTitle;
    const msg = `📈 異起舒膚｜DermaCare 回診趨勢摘要\n📊 趨勢推估：${trendTxt}\n🔍 反覆線索：${factorTxt}\n🩹 發作快照：${fFlares.length} 次（平均癢 ${avgFlareItch} / 痛 ${avgFlarePain}）\n💊 有效處置：${helpfulTreatments.map((h) => h.name).join('、') || '尚無'}${aiBriefing ? `\n\n🤖 AI 重點：\n${aiBriefing}` : ''}`;
    handleSendToLine(msg);
  };

  const trendBadge = !regressionResult
    ? null
    : regressionResult.direction === 'improving'
    ? { icon: <TrendingDown size={15} />, text: isZh ? '趨勢改善中' : 'Improving', cls: 'bg-emerald-100 text-emerald-700 border-emerald-200' }
    : regressionResult.direction === 'worsening'
    ? { icon: <TrendingUp size={15} />, text: isZh ? '風險上升趨勢' : 'Rising Risk', cls: 'bg-rose-100 text-rose-700 border-rose-200' }
    : { icon: <Activity size={15} />, text: isZh ? '趨勢平穩' : 'Stable', cls: 'bg-sky-100 text-sky-700 border-sky-200' };

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 space-y-5 relative">
      {/* 頁首標題卡 */}
      <div className="bg-white rounded-3xl p-4 shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            setActiveTab('atopic');
            setView('dashboard');
          }}
          className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition shrink-0"
        >
          <ChevronLeft size={22} />
        </button>
        <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100 flex items-center justify-center shrink-0">
          <TrendingUp size={21} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-extrabold text-slate-900 leading-tight truncate">{ui.title}</h2>
          <p className="text-xs text-slate-500 mt-0.5 truncate">{t('tab_atopic')}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setDemoMode((v) => !v);
            setAiBriefing('');
          }}
          className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition shrink-0 ${
            demoMode
              ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-indigo-50 hover:text-indigo-700'
          }`}
        >
          {demoMode ? (isZh ? '✓ 範例展示中' : '✓ Demo On') : (isZh ? '📊 範例展示' : '📊 Demo')}
        </button>
      </div>

      {/* 兩格極簡切換：趨勢預測與因子 / 醫師回診摘要 */}
      <div className="grid grid-cols-2 gap-1.5 bg-slate-200/70 p-1.5 rounded-2xl">
        <button
          type="button"
          onClick={() => setSubTab('trend')}
          className={`py-2.5 rounded-xl text-sm font-extrabold flex items-center justify-center gap-1.5 transition ${
            subTab === 'trend' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <TrendingUp size={16} />
          <span>{ui.tabTrend}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('summary')}
          className={`py-2.5 rounded-xl text-sm font-extrabold flex items-center justify-center gap-1.5 transition ${
            subTab === 'summary' ? 'bg-white text-teal-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ClipboardList size={16} />
          <span>{ui.tabSummary}</span>
        </button>
      </div>

      {/* 時間區間膠囊列（輕巧單行） */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex gap-1.5">
          {[
            { days: 7, label: isZh ? '近 7 天' : '7D' },
            { days: 14, label: isZh ? '近 14 天' : '14D' },
            { days: 0, label: isZh ? '全部紀錄' : 'All' }
          ].map((opt) => (
            <button
              key={opt.days}
              type="button"
              onClick={() => setRangeDays(opt.days)}
              className={`px-3 py-1 rounded-full text-xs font-extrabold border transition ${
                rangeDays === opt.days
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-indigo-50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        {demoMode && (
          <span className="text-[11px] font-extrabold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
            {isZh ? '目前為 14 天模擬範例（未更動真實紀錄）' : 'Simulated 14-day demo data'}
          </span>
        )}
      </div>

      {/* ================= 分頁 1：線性迴歸趨勢預測與關鍵因子 ================= */}
      {subTab === 'trend' && (
        <div className="space-y-5 animate-[fadeIn_0.25s_ease-out]">
          {/* 1. 線性迴歸趨勢預測卡片 */}
          <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  📈 {isZh ? '線性迴歸病況趨勢與未來 3 日推估' : 'Linear Regression Trend & 3-Day Forecast'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {hasTrendEnough ? metricLabel : (isZh ? '依據 Po-SCORAD 或發作癢感紀錄進行線性趨勢推估' : 'Based on Po-SCORAD or flare itch logs')}
                </p>
              </div>
              {trendBadge && (
                <span className={`text-xs font-extrabold px-3 py-1 rounded-full border flex items-center gap-1 ${trendBadge.cls}`}>
                  {trendBadge.icon} {trendBadge.text}
                </span>
              )}
            </div>

            {loadingAll && !demoMode ? (
              <div className="py-10 text-center text-sm text-slate-400 font-bold animate-pulse">Loading...</div>
            ) : !regressionResult ? (
              <div className="p-6 rounded-2xl bg-amber-50/70 border border-amber-200 text-center space-y-3">
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 font-black text-base">
                  ⏳ {ui.insufficientTitle}
                </div>
                <p className="text-xs sm:text-sm text-amber-900/90 max-w-md mx-auto leading-relaxed">
                  {isZh
                    ? `目前僅有 ${Math.max(fPoscorad.length, fFlares.length)} 筆可用分數紀錄（需至少 3 筆 Po-SCORAD 或發作快照，才能進行線性迴歸推估）。`
                    : `Only ${Math.max(fPoscorad.length, fFlares.length)} score log(s) found. At least 3 Po-SCORAD or flare logs are required for linear regression.`}
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setView('ad_poscorad')}
                    className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-extrabold shadow-sm transition"
                  >
                    {isZh ? '去填 Po-SCORAD' : 'Log Po-SCORAD'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDemoMode(true)}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold shadow-sm transition"
                  >
                    📊 {isZh ? '開啟 14 天範例體驗' : 'Try 14-Day Demo'}
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* 3 格核心統計 KPI */}
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="p-3 rounded-2xl bg-violet-50/70 border border-violet-100 text-center">
                    <div className="text-[11px] font-bold text-slate-500">{isZh ? '最新分數' : 'Latest'}</div>
                    <div className="text-2xl font-black text-violet-700">{regressionResult.latestVal}</div>
                  </div>
                  <div className="p-3 rounded-2xl bg-indigo-50/70 border border-indigo-100 text-center">
                    <div className="text-[11px] font-bold text-slate-500">{isZh ? '每日斜率' : 'Slope / Day'}</div>
                    <div className={`text-2xl font-black ${regressionResult.slope <= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {regressionResult.slope > 0 ? `+${regressionResult.slope}` : regressionResult.slope}
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-100 text-center">
                    <div className="text-[11px] font-bold text-slate-500">{isZh ? '未來 3 日推估' : '+3d Forecast'}</div>
                    <div className="text-2xl font-black text-amber-700">{regressionResult.next3Val}</div>
                  </div>
                </div>

                {/* 折線圖：實際紀錄 + 線性趨勢 + 未來 3 日虛線預測 */}
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={regressionResult.chartPoints} margin={{ top: 10, right: 16, left: -18, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, metricMax]} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgb(0 0 0 / 0.1)' }} />
                      {useScoradSeries && <ReferenceLine y={25} stroke="#f59e0b" strokeDasharray="3 3" />}
                      {useScoradSeries && <ReferenceLine y={50} stroke="#f43f5e" strokeDasharray="3 3" />}
                      <Line
                        type="monotone"
                        dataKey="actual"
                        name={isZh ? '實際分數' : 'Actual'}
                        stroke="#7c3aed"
                        strokeWidth={3}
                        dot={{ r: 4, fill: '#7c3aed' }}
                        connectNulls={false}
                      />
                      <Line
                        type="linear"
                        dataKey="trend"
                        name={isZh ? '線性迴歸線' : 'Regression'}
                        stroke="#94a3b8"
                        strokeWidth={2}
                        strokeDasharray="4 4"
                        dot={false}
                        connectNulls={true}
                      />
                      <Line
                        type="linear"
                        dataKey="forecast"
                        name={isZh ? '未來 3 日推估' : 'Forecast (+3d)'}
                        stroke="#f59e0b"
                        strokeWidth={3}
                        strokeDasharray="6 4"
                        dot={{ r: 4, fill: '#f59e0b' }}
                        connectNulls={true}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-slate-500 px-1">
                  <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-violet-600 inline-block" />{isZh ? '實際紀錄' : 'Actual'}</span>
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />{isZh ? '未來 3 日推估' : '+3d Forecast'}</span>
                  </div>
                  <span>R² = {regressionResult.r2}% · n = {regressionResult.count}</span>
                </div>
              </>
            )}
          </div>

          {/* 2. 跨模組關鍵因子排行（誘因線索 ＋ 有效舒緩處置） */}
          <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-4">
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2 pb-2 border-b border-slate-100">
              🔍 {isZh ? '反覆出現的關鍵誘因線索排行' : 'Top Co-occurring Trigger Clues'}
            </h3>

            {!hasFactorEnough || keyFactors.length === 0 ? (
              <div className="p-5 rounded-2xl bg-slate-50/80 border border-dashed border-slate-200 text-center space-y-1.5">
                <div className="font-black text-amber-700 text-sm">⏳ {ui.insufficientTitle}</div>
                <p className="text-xs text-slate-500">
                  {isZh
                    ? `需累積至少 3 筆含發作標記的足跡或發作快照（目前 ${totalFactorSamples} 筆），才會列出高頻共現線索。`
                    : `Needs at least 3 flare-linked logs (currently ${totalFactorSamples}).`}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {keyFactors.map((kf, idx) => {
                  const maxC = keyFactors[0].count || 1;
                  const barPct = Math.max(18, Math.round((kf.count / maxC) * 100));
                  const barColors = ['bg-rose-500', 'bg-amber-500', 'bg-violet-500', 'bg-sky-500', 'bg-teal-500', 'bg-indigo-500'];
                  return (
                    <div key={`${kf.category}-${kf.name}`} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-extrabold">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] shrink-0">{kf.category}</span>
                          <span className="text-slate-800 truncate">{kf.name}</span>
                        </div>
                        <span className="text-slate-500 shrink-0 ml-2">{kf.count} {isZh ? '次' : 'x'}</span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                        <div className={`h-full rounded-full ${barColors[idx % barColors.length]}`} style={{ width: `${barPct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 最有幫助的舒緩處置 */}
            {helpfulTreatments.length > 0 && (
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <div className="text-xs font-extrabold text-emerald-700">
                  💊 {isZh ? '統計期間回饋「有改善」的處置方式' : 'Most Helpful Treatments & Care'}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {helpfulTreatments.map((ht, i) => (
                    <span key={i} className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {ht.category === 'med' ? '💊' : '🧊'} {ht.name} × {ht.count}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="p-3 rounded-2xl bg-slate-50/80 border border-slate-200/80 text-xs text-slate-500 flex items-start gap-2">
              <AlertCircle size={15} className="text-slate-400 shrink-0 mt-0.5" />
              <span>{ui.disclaimer}</span>
            </div>
          </div>
        </div>
      )}

      {/* ================= 分頁 2：醫師回診摘要與 AI 整理 ================= */}
      {subTab === 'summary' && (
        <div className="space-y-5 animate-[fadeIn_0.25s_ease-out]">
          {/* 一頁式回診重點總覽卡 */}
          <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <ClipboardList size={20} className="text-teal-600" />
                  {isZh ? '門診 60 秒回診摘要卡' : '60-Second Doctor Visit Summary'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isZh ? '自動整合行程足跡、發作快照、Po-SCORAD 與用藥處置紀錄' : 'Auto-compiled from footprints, flares, Po-SCORAD & treatments'}
                </p>
              </div>
              <button
                type="button"
                onClick={handlePrintDoctorSummary}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold shadow-sm flex items-center gap-1.5 transition active:scale-95"
              >
                <Printer size={15} /> {isZh ? '列印 / 存 PDF' : 'Print / PDF'}
              </button>
            </div>

            {/* 4 格總覽指標 */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-2xl bg-violet-50/70 border border-violet-100 text-center">
                <div className="text-[11px] font-bold text-slate-500">{isZh ? 'Po-SCORAD 次數' : 'Po-SCORAD'}</div>
                <div className="text-xl font-black text-violet-700 mt-0.5">{fPoscorad.length}</div>
              </div>
              <div className="p-3 rounded-2xl bg-rose-50/70 border border-rose-100 text-center">
                <div className="text-[11px] font-bold text-slate-500">{isZh ? '發作快照' : 'Flares'}</div>
                <div className="text-xl font-black text-rose-600 mt-0.5">{fFlares.length}</div>
              </div>
              <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-100 text-center">
                <div className="text-[11px] font-bold text-slate-500">{isZh ? '平均癢／痛' : 'Avg Itch/Pain'}</div>
                <div className="text-xl font-black text-amber-700 mt-0.5">{avgFlareItch} / {avgFlarePain}</div>
              </div>
              <div className="p-3 rounded-2xl bg-teal-50/70 border border-teal-100 text-center">
                <div className="text-[11px] font-bold text-slate-500">{isZh ? '用藥／處置' : 'Treatments'}</div>
                <div className="text-xl font-black text-teal-700 mt-0.5">{fTreatments.length}</div>
              </div>
            </div>

            {/* 結構化條列重點 */}
            <div className="space-y-2.5 text-xs sm:text-sm">
              <div className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-100">
                <span className="font-extrabold text-slate-900">📈 {isZh ? '趨勢推估：' : 'Trend: '}</span>
                <span className="text-slate-700">
                  {regressionResult
                    ? isZh
                      ? `${metricLabel} 最新 ${regressionResult.latestVal} 分，斜率 ${regressionResult.slope > 0 ? '+' : ''}${regressionResult.slope}/日，未來 3 日推估 ${regressionResult.next3Val} 分。`
                      : `${metricLabel} latest ${regressionResult.latestVal}, slope ${regressionResult.slope}/day, +3d forecast ${regressionResult.next3Val}.`
                    : ui.insufficientTitle}
                </span>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-100 space-y-1">
                <div>
                  <span className="font-extrabold text-slate-900">🩹 {isZh ? '好發部位：' : 'Frequent Areas: '}</span>
                  <span className="text-slate-700">
                    {topBodyParts.length > 0 ? topBodyParts.map((b) => `${b.name} (${b.count})`).join('、') : (isZh ? '尚無發作部位紀錄' : 'None yet')}
                  </span>
                </div>
                {profileFrequentAreas.length > 0 && (
                  <div className="text-xs text-slate-500">
                    <span className="font-bold">{isZh ? '檔案常發部位：' : 'Profile Baseline: '}</span>
                    {profileFrequentAreas.join('、')}
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-100">
                <span className="font-extrabold text-slate-900">🔍 {isZh ? '反覆出現線索：' : 'Recurring Clues: '}</span>
                <span className="text-slate-700">
                  {hasFactorEnough && keyFactors.length > 0
                    ? keyFactors.slice(0, 4).map((k) => `${k.name} (×${k.count})`).join('、')
                    : ui.insufficientTitle}
                </span>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-100 space-y-1">
                <div>
                  <span className="font-extrabold text-slate-900">💊 {isZh ? '用藥與舒緩摘要：' : 'Treatments: '}</span>
                  <span className="text-slate-700">
                    {isZh
                      ? `類固醇記錄 ${steroidDaysCount} 天｜回饋有效：${helpfulTreatments.map((h) => h.name).join('、') || '尚無'}`
                      : `Steroid days: ${steroidDaysCount} | Helpful: ${helpfulTreatments.map((h) => h.name).join(', ') || 'None'}`}
                  </span>
                </div>
                {profileRegularMeds.length > 0 && (
                  <div className="text-xs text-slate-500">
                    <span className="font-bold">{isZh ? '常規藥膏／保濕品：' : 'Regular Meds/Lotion: '}</span>
                    {profileRegularMeds.join('、')}
                  </div>
                )}
              </div>
            </div>

            {/* AI 一鍵產出醫師口述摘要 */}
            <div className="pt-2 space-y-3">
              <button
                type="button"
                disabled={isGenAI}
                onClick={generateAIBriefing}
                className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold rounded-2xl shadow-md transition flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Sparkles size={18} />
                <span>{isGenAI ? (isZh ? 'AI 正在整理回診口述重點...' : 'Generating briefing...') : (isZh ? 'AI 產出門診 60 秒口述重點與提問清單' : 'Generate AI Doctor Visit Briefing')}</span>
              </button>

              {aiBriefing && (
                <div className="p-4 sm:p-5 rounded-2xl bg-indigo-50/60 border border-indigo-100 text-sm text-slate-800 whitespace-pre-wrap leading-relaxed animate-[fadeIn_0.25s_ease-out]">
                  {aiBriefing}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handlePrintDoctorSummary}
                  className="py-3 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-xl shadow-sm flex items-center justify-center gap-2 text-sm transition"
                >
                  <Printer size={16} /> {isZh ? '匯出 A4 回診摘要 (PDF)' : 'Export A4 PDF Summary'}
                </button>
                <button
                  type="button"
                  onClick={shareSummaryToLine}
                  className="py-3 bg-[#06C755] hover:bg-[#05b34c] text-white font-bold rounded-xl shadow-sm flex items-center justify-center gap-2 text-sm transition"
                >
                  <Share2 size={16} /> {t('send_line')}
                </button>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50/80 border border-slate-200/80 text-xs text-slate-500 flex items-start gap-2">
              <AlertCircle size={15} className="text-slate-400 shrink-0 mt-0.5" />
              <span>{ui.disclaimer}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* 📚 異位性皮膚炎專屬模組 7：AI 衛教與友善醫師地圖（RAG 知識庫問答＋可列印衛教資料包＋友善皮膚科地圖） */
const ADF7EduClinicView = () => {
  const {
    profile, lang, t,
    setView, setActiveTab, showToast, addExp, handleSendToLine
  } = useAppContext();

  const isZh = lang.startsWith('zh');

  // 經確認之異位性皮膚炎居家衛教知識庫（RAG 檢索來源，共 6 篇核心主題）
  const VERIFIED_KB = [
    {
      id: 'kb_bath',
      icon: '🧴',
      category: isZh ? '清潔與保濕' : 'Bath & Moisture',
      title: isZh ? '溫水沐浴與「3 分鐘黃金保濕法則」' : 'Lukewarm Bath & 3-Minute Moisturizing Rule',
      source: isZh ? '異膚日常基礎照護指引' : 'Daily Skin Barrier Guide',
      keywords: ['洗澡', '沐浴', '水溫', '保濕', '乳液', '乳霜', '凡士林', '乾燥', '脫屑', '3分鐘', 'bath', 'lotion', 'moisturizer', 'dry'],
      summary: isZh
        ? '水溫維持約 32–36°C（微溫不燙手），洗澡時間 5–10 分鐘，使用無香料、弱酸性溫和潔膚品。擦乾時以純棉毛巾「輕按」吸乾水分，切勿用力搓揉，並在出浴後 3 分鐘內趁皮膚微濕厚塗無香料保濕乳霜或乳液，每日至少補擦 2–3 次。'
        : 'Keep bath water lukewarm (32–36°C) for 5–10 minutes using fragrance-free gentle cleansers. Pat skin dry gently with a cotton towel and apply thick fragrance-free moisturizer within 3 minutes while skin is still slightly damp, reapplying 2–3 times daily.'
    },
    {
      id: 'kb_steroid',
      icon: '💊',
      category: isZh ? '正確用藥觀念' : 'Medication Guide',
      title: isZh ? '外用藥膏擦法與「指尖單位 (FTU)」原則' : 'Topical Meds & Fingertip Unit (FTU) Rule',
      source: isZh ? '皮膚科安全用藥衛教' : 'Dermatology Safe Meds Edu',
      keywords: ['藥膏', '類固醇', '非類固醇', '停藥', '劑量', '指尖', 'ftu', '順序', '擦藥', '副作用', 'steroid', 'ointment', 'cream', 'med'],
      summary: isZh
        ? '急性紅腫發炎期需遵照皮膚科醫師處方規律擦藥，不可因擔心副作用而自行停藥或只擦極薄一層，否則反覆發作反而延長病程。1 個指尖單位（成人食指第一節長度擠出的藥膏）約可塗抹兩個成人手掌大的患部；通常先擦保濕或藥膏可依醫囑間隔 15 分鐘分層塗抹，切勿自行變更處方強度或停藥。'
        : 'Follow your dermatologist’s prescription during active flares—avoid stopping abruptly on your own. One Fingertip Unit (FTU) covers an area roughly equal to two adult palms. Separate moisturizer and medicated ointment by ~15 minutes as advised, and never alter prescription doses without consulting your doctor.'
    },
    {
      id: 'kb_itch',
      icon: '🧊',
      category: isZh ? '夜間止癢舒緩' : 'Night Itch Relief',
      title: isZh ? '半夜突發搔癢與「不抓抓」物理舒緩法' : 'Handling Sudden & Nighttime Itching',
      source: isZh ? '親子舒緩照護手冊' : 'Family Comfort Handbook',
      keywords: ['癢', '半夜', '睡不著', '睡眠', '抓', '破皮', '冰敷', '濕敷', '止癢', '指甲', 'itch', 'night', 'sleep', 'scratch', 'ice'],
      summary: isZh
        ? '搔癢發作時，直接搔抓會破壞皮膚屏障造成「越抓越癢」惡性循環。建議優先採「物理止癢」：① 以毛巾包覆冰敷袋冷敷患部 5–10 分鐘；② 以掌心輕拍或塗抹冷藏後的無香料乳液；③ 定期剪短磨平指甲，睡前可搭配深呼吸或繪本轉移注意力，降低抓破流血風險。'
        : 'Scratching damages the skin barrier and worsens the itch-scratch cycle. Try physical relief first: (1) apply a towel-wrapped cooling pack for 5–10 min; (2) gently pat skin or apply chilled fragrance-free moisturizer; (3) keep fingernails trimmed smooth and use calm bedtime routines.'
    },
    {
      id: 'kb_env',
      icon: '🏠',
      category: isZh ? '居家環境與衣著' : 'Home & Clothing',
      title: isZh ? '溫濕度控管、防蟎寢具與純棉穿著' : 'Humidity, Dust Mites & Cotton Clothing',
      source: isZh ? '過敏原與環境控制指引' : 'Allergen Control Guide',
      keywords: ['塵蟎', '濕度', '溫度', '流汗', '冷氣', '衣服', '純棉', '毛衣', '床單', '枕套', '環境', 'dust', 'mite', 'humidity', 'sweat', 'cotton'],
      summary: isZh
        ? '室內建議維持溫度 22–25°C、相對濕度 45–55%，降低塵蟎與黴菌繁殖。貼身衣物選擇寬鬆、無標籤摩擦的 100% 純棉材質，避免羊毛或粗糙化纖直接接觸皮膚；運動或外出流汗後，盡快以微濕純棉毛巾輕壓拭汗並補擦保濕，避免汗液鹽分刺激患部。'
        : 'Maintain indoor temperature around 22–25°C and humidity at 45–55%. Dress in loose 100% cotton clothing without scratchy tags, avoiding wool directly on skin. After sweating, gently blot with a damp cotton towel and reapply moisturizer promptly.'
    },
    {
      id: 'kb_diet',
      icon: '🍽️',
      category: isZh ? '飲食與營養均衡' : 'Balanced Diet',
      title: isZh ? '外食觀察原則：避免過度忌口影響成長' : 'Smart Dining Without Over-Restricting',
      source: isZh ? '兒童過敏營養衛教' : 'Pediatric Allergy Nutrition',
      keywords: ['食物', '吃', '飲食', '過敏原', '外食', '海鮮', '牛奶', '雞蛋', '花生', '忌口', 'food', 'diet', 'allergy', 'eat'],
      summary: isZh
        ? '並非所有異位性皮膚炎發作都由食物引起！未經皮膚科或過敏專科醫師評估前，請勿自行全面禁止牛奶、蛋或魚類，以免影響孩子發育。建議透過「行程足跡」持續記錄外食與發作時間，整理出反覆出現的飲食線索，回診時再與醫師共同討論是否需要進一步檢測或調整。'
        : 'Not all flares are triggered by food. Avoid strictly eliminating milk, eggs, or fish without a specialist’s evaluation to protect child growth. Instead, log meals and flare timing consistently and discuss recurring patterns with your doctor.'
    },
    {
      id: 'kb_redflag',
      icon: '🚨',
      category: isZh ? '紅旗就醫警訊' : 'Red-Flag Warning',
      title: isZh ? '出現這些症狀時，請儘速就醫評估' : 'When to Seek Prompt Medical Care',
      source: isZh ? '皮膚感染與急症轉介指引' : 'Infection & Referral Guide',
      keywords: ['紅旗', '感染', '流膿', '滲液', '水泡', '黃痂', '發燒', '腫脹', '眼睛', '就醫', '急診', '嚴重', 'infection', 'pus', 'fever', 'oozing', 'blister', 'doctor'],
      summary: isZh
        ? '若發現患部出現以下任一紅旗徵兆，可能代表合併細菌感染（如金黃色葡萄球菌）或皰疹病毒感染，請儘速至皮膚科或兒科就醫：① 傷口持續滲黃色膿液或出現蜜黃色厚痂；② 紅腫熱痛範圍快速擴大；③ 突發密集小水泡；④ 合併發燒、畏寒或精神不佳；⑤ 眼周嚴重紅腫影響視線。'
        : 'Seek prompt dermatology or pediatric care if you notice: (1) yellow pus or honey-colored crusting; (2) rapidly spreading redness, warmth, or swelling; (3) sudden clusters of small blisters; (4) fever or lethargy; or (5) severe swelling around the eyes.'
    }
  ];

  // 台灣友善皮膚科與兒童過敏門診精選參考名錄（搭配即時 Overpass API 地圖搜尋）
  const FRIENDLY_CLINIC_DIRECTORY = [
    { id: 'c_kh_1', name: '高雄醫學大學附設中和紀念醫院 皮膚部／兒童過敏科', type: 'hospital', tags: ['醫院門診', '皮膚科專科', '親子友善'], lat: 22.6461, lon: 120.3095, address: '高雄市三民區自由一路100號', phone: '07-3121101', note: '設有異位性皮膚炎整合照護與兒童過敏專科門診' },
    { id: 'c_kh_2', name: '高雄長庚紀念醫院 皮膚科／兒童過敏氣喘風濕科', type: 'hospital', tags: ['醫院門診', '皮膚科專科', '親子友善'], lat: 22.6502, lon: 120.3556, address: '高雄市鳥松區大埤路123號', phone: '07-7317123', note: '提供完整兒童異膚評估、衛教與過敏原門診' },
    { id: 'c_kh_3', name: '高雄榮民總醫院 皮膚科', type: 'hospital', tags: ['醫院門診', '皮膚科專科'], lat: 22.6778, lon: 120.3227, address: '高雄市左營區大中一路386號', phone: '07-3422121', note: '專業皮膚科與過敏免疫門診' },
    { id: 'c_kh_4', name: '義大醫院 皮膚科／小兒科', type: 'hospital', tags: ['醫院門診', '皮膚科專科', '親子友善'], lat: 22.7654, lon: 120.3646, address: '高雄市燕巢區義大路1號', phone: '07-6150011', note: '北高雄就醫便利，提供皮膚科與小兒過敏追蹤' },
    { id: 'c_tp_1', name: '臺大醫院 皮膚部／小兒過敏免疫風濕科', type: 'hospital', tags: ['醫院門診', '皮膚科專科', '親子友善'], lat: 25.0408, lon: 121.5190, address: '台北市中正區中山南路7號', phone: '02-23123456', note: '兒童異位性皮膚炎與過敏專科權威中心' },
    { id: 'c_tp_2', name: '馬偕紀念醫院 皮膚科／小兒過敏免疫科', type: 'hospital', tags: ['醫院門診', '皮膚科專科', '親子友善'], lat: 25.0586, lon: 121.5226, address: '台北市中山區中山北路二段92號', phone: '02-25433535', note: '設有親子友善異膚衛教與兒童過敏門診' },
    { id: 'c_tc_1', name: '臺中榮民總醫院 皮膚科／兒童過敏免疫科', type: 'hospital', tags: ['醫院門診', '皮膚科專科', '親子友善'], lat: 24.1846, lon: 120.6056, address: '台中市西屯區臺灣大道四段1650號', phone: '04-23592525', note: '中部醫學中心，設有異位性皮膚炎衛教門診' },
    { id: 'c_tn_1', name: '成大醫院 皮膚部／小兒過敏免疫科', type: 'hospital', tags: ['醫院門診', '皮膚科專科', '親子友善'], lat: 23.0020, lon: 120.2194, address: '台南市北區勝利路138號', phone: '06-2353535', note: '南部醫學中心，提供皮膚與兒童過敏整合照護' }
  ];

  const QUICK_QUESTIONS = isZh
    ? [
        '洗完澡怎麼擦乳液最有效？',
        '類固醇藥膏可以突然停擦嗎？',
        '半夜癢到睡不著怎麼辦？',
        '出現哪些症狀要立刻就醫？'
      ]
    : [
        'How should I moisturize after a bath?',
        'Can I stop steroid cream abruptly?',
        'How to calm sudden nighttime itching?',
        'What red-flag signs need a doctor?'
      ];

  const ui = {
    title: t('ad_m7_title'),
    tabRag: isZh ? 'AI 衛教知識庫' : 'AI Care Edu (RAG)',
    tabMap: isZh ? '友善醫師地圖' : 'Friendly Clinic Map',
    disclaimer: isZh
      ? '醫療界線聲明：本區 AI 衛教問答僅依據內建經確認之異膚基礎照護知識庫回覆，絕不進行疾病診斷或變更醫師處方；若出現傷口滲膿、發燒或紅腫擴大，請立即就醫。'
      : 'Medical Boundary Notice: AI education answers are grounded in verified home-care guides only and never diagnose or alter prescriptions. Seek prompt medical care for signs of infection.'
  };

  // 兩格清爽切換：AI 衛教知識庫 / 友善醫師地圖
  const [subTab, setSubTab] = useState('rag'); // 'rag' | 'map'

  // ================= 分頁 1：RAG 知識庫與 AI 問答狀態 =================
  const [expandedKbId, setExpandedKbId] = useState('kb_bath');
  const [question, setQuestion] = useState('');
  const [qaHistory, setQaHistory] = useState([]);
  const [isAsking, setIsAsking] = useState(false);

  // ================= 分頁 2：友善皮膚科地圖狀態 =================
  const [userCoords, setUserCoords] = useState(null);
  const [clinics, setClinics] = useState([]);
  const [clinicFilter, setClinicFilter] = useState('all'); // 'all' | 'derm' | 'family' | 'hospital'
  const [loadingMap, setLoadingMap] = useState(false);
  const [selectedClinicId, setSelectedClinicId] = useState(null);
  const mapRef = useRef(null);
  const markersRef = useRef(null);

  // 計算兩點距離（公里）
  const calcDistanceKm = (lat1, lon1, lat2, lon2) => {
    const R = 6371;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
  };

  // 簡易本機 RAG 檢索器：根據關鍵字比對選出最相關的 1–2 篇經確認知識卡
  const retrieveVerifiedDocs = (queryText) => {
    const q = (queryText || '').toLowerCase();
    const scored = VERIFIED_KB.map((docItem) => {
      let score = 0;
      docItem.keywords.forEach((kw) => {
        if (q.includes(kw.toLowerCase())) score += 3;
      });
      if (q.includes(docItem.category.toLowerCase())) score += 2;
      return { docItem, score };
    }).sort((a, b) => b.score - a.score);

    const hits = scored.filter((s) => s.score > 0).slice(0, 2).map((s) => s.docItem);
    return hits.length > 0 ? hits : [VERIFIED_KB[0], VERIFIED_KB[5]];
  };

  const handleAskRag = async (presetQ = null) => {
    const qText = (presetQ !== null ? presetQ : question).trim();
    if (!qText || isAsking) return;
    if (presetQ === null) setQuestion('');

    const retrieved = retrieveVerifiedDocs(qText);
    const isRedFlagQ = /流膿|滲液|黃痂|發燒|水泡|感染|眼睛腫|嚴重|pus|fever|infection|oozing|blister/i.test(qText);

    setIsAsking(true);
    const contextText = retrieved
      .map((d, idx) => `[參考資料 ${idx + 1}：${d.title}（${d.source}）]\n${d.summary}`)
      .join('\n\n');

    const prompt = `You are a gentle, strictly grounded Atopic Dermatitis Health Educator for "異起舒膚｜DermaCare".
ONLY answer based on the following VERIFIED knowledge base excerpts. Do NOT invent unverified folk remedies, do NOT diagnose medical conditions, and do NOT tell users to stop or change prescribed medication dosages.
If the user mentions infection signs (pus, fever, spreading redness, blisters, eye swelling), put a clear red-flag reminder to see a dermatologist promptly at the very top.

Verified Knowledge Base Excerpts:
${contextText}

User's Question: "${qText}"
Patient context (optional): Atopic Dermatitis=${profile?.atopicDermatitis ? 'Yes' : 'Unspecified'}.

Respond strictly in ${lang} with clear, warm, concise bullet points (3-5 short lines), citing which verified topic(s) were referenced.`;

    try {
      const answer = await callGemini(prompt);
      setQaHistory((prev) => [
        {
          id: Date.now(),
          q: qText,
          a: answer,
          citations: retrieved.map((d) => ({ id: d.id, icon: d.icon, title: d.title })),
          redFlag: isRedFlagQ
        },
        ...prev
      ]);
      addExp(5);
    } catch (e) {
      // 若 API 逾時或離線，仍直接回覆本機檢索到的經確認知識卡，確保衛教永不中斷
      const fallbackText = retrieved.map((d) => `${d.icon}【${d.title}】\n${d.summary}`).join('\n\n');
      setQaHistory((prev) => [
        {
          id: Date.now(),
          q: qText,
          a: `${isZh ? '（離線知識庫即時檢索回覆）\n' : '(Offline Verified Knowledge Base)\n'}${fallbackText}`,
          citations: retrieved.map((d) => ({ id: d.id, icon: d.icon, title: d.title })),
          redFlag: isRedFlagQ
        },
        ...prev
      ]);
    }
    setIsAsking(false);
  };

  // ================= 列印 / 另存 A4 衛教資料包 (PDF) =================
  const escapeHtml = (str) => String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  const handlePrintEduBooklet = () => {
    const cardsHtml = VERIFIED_KB.map(
      (item, idx) => `
      <div class="card">
        <div class="card-head">${idx + 1}. ${escapeHtml(item.icon)} ${escapeHtml(item.title)} <span class="tag">${escapeHtml(item.source)}</span></div>
        <p>${escapeHtml(item.summary)}</p>
      </div>`
    ).join('');

    const htmlContent = `<!DOCTYPE html>
<html lang="${isZh ? 'zh-Hant' : 'en'}">
<head>
  <meta charset="UTF-8" />
  <title>異起舒膚｜DermaCare - ${isZh ? '異位性皮膚炎居家衛教資料包' : 'Atopic Dermatitis Care Booklet'}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft JhengHei", "Noto Sans TC", sans-serif; color: #0f172a; margin: 0; padding: 12px; font-size: 13px; line-height: 1.6; }
    .header { border-bottom: 2.5px solid #0284c7; padding-bottom: 10px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-end; }
    .brand { font-size: 11px; font-weight: 800; color: #0284c7; letter-spacing: 0.06em; }
    .title { font-size: 20px; font-weight: 800; margin: 4px 0 0; }
    .card { border: 1px solid #e2e8f0; border-left: 4px solid #0284c7; border-radius: 8px; padding: 10px 12px; margin-bottom: 10px; page-break-inside: avoid; background: #f8fafc; }
    .card-head { font-weight: 800; font-size: 13.5px; color: #0f172a; margin-bottom: 4px; }
    .tag { font-size: 10px; background: #e0f2fe; color: #0369a1; padding: 2px 6px; border-radius: 999px; margin-left: 6px; }
    p { margin: 4px 0 0; color: #334155; font-size: 12.5px; }
    .footer { margin-top: 16px; padding-top: 10px; border-top: 1px solid #cbd5e1; font-size: 11px; color: #64748b; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">異起舒膚｜DERMACARE FAMILY CARE BOOKLET</div>
      <div class="title">${isZh ? '異位性皮膚炎居家照護衛教資料包' : 'Atopic Dermatitis Home Care Booklet'}</div>
    </div>
    <div style="font-size:11px;color:#64748b;">${new Date().toLocaleDateString(isZh ? 'zh-TW' : 'en-US')}</div>
  </div>
  ${cardsHtml}
  <div class="footer">${escapeHtml(ui.disclaimer)}</div>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=880,height=980');
    if (win) {
      win.document.open();
      win.document.write(htmlContent);
      win.document.close();
      setTimeout(() => { win.focus(); win.print(); }, 250);
    } else {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);
      iframe.contentWindow.document.open();
      iframe.contentWindow.document.write(htmlContent);
      iframe.contentWindow.document.close();
      setTimeout(() => {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
        setTimeout(() => document.body.removeChild(iframe), 1500);
      }, 250);
    }
  };

  // ================= 分頁 2：友善皮膚科地圖初始化與定位搜尋 =================
  const renderMapMarkers = (lat, lon, list) => {
    if (!mapRef.current || !window.L) return;
    mapRef.current.setView([lat, lon], 13);
    if (markersRef.current) markersRef.current.clearLayers();
    else markersRef.current = window.L.layerGroup().addTo(mapRef.current);

    const userIcon = window.L.divIcon({
      html: '<div style="font-size:24px; filter: drop-shadow(0px 2px 2px rgba(0,0,0,0.45));">📍</div>',
      className: '',
      iconSize: [24, 24],
      iconAnchor: [12, 24]
    });
    window.L.marker([lat, lon], { icon: userIcon })
      .bindPopup(`<b>${isZh ? '您的位置' : 'Your Location'}</b>`)
      .addTo(markersRef.current);

    const clinicIcon = window.L.divIcon({
      html: '<div style="font-size:22px; filter: drop-shadow(0px 2px 2px rgba(0,0,0,0.35));">🏥</div>',
      className: '',
      iconSize: [24, 24],
      iconAnchor: [12, 12],
      popupAnchor: [0, -12]
    });

    list.forEach((c) => {
      const navUrl = `https://www.google.com/maps/dir/?api=1&origin=${lat},${lon}&destination=${c.lat},${c.lon}`;
      window.L.marker([c.lat, c.lon], { icon: clinicIcon })
        .bindPopup(
          `<b>🏥 ${c.name}</b><br/><span style="font-size:11px;color:#475569;">${c.address || ''}</span><br/><a href="${navUrl}" target="_blank" style="color:#0284c7;font-weight:bold;">${isZh ? '開啟 Google Maps 導航 →' : 'Navigate →'}</a>`
        )
        .addTo(markersRef.current);
    });
  };

  const searchFriendlyClinics = async (useGps = false, notify = false) => {
    setLoadingMap(true);
    try {
      const loc = await getSmartLocation(useGps);
      setUserCoords(loc);

      // 1. 先從精選友善皮膚科與醫學中心名錄挑出 40km 內的院所
      const nearbyDirectory = FRIENDLY_CLINIC_DIRECTORY
        .map((c) => ({ ...c, distanceKm: calcDistanceKm(loc.lat, loc.lon, c.lat, c.lon) }))
        .filter((c) => c.distanceKm <= 40);

      // 2. 同步查詢 OpenStreetMap Overpass API 尋找 6km 內的皮膚科／小兒科／診所醫院
      let osmClinics = [];
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        const q = `[out:json][timeout:6];(nwr["healthcare:speciality"~"dermatology|allergology|paediatrics"](around:6000,${loc.lat},${loc.lon});nwr["amenity"~"clinic|hospital"]["name"~"皮膚|小兒|過敏|Derm|Skin|Allerg"](around:6000,${loc.lat},${loc.lon}););out center 18;`;
        const res = await fetch('https://overpass-api.de/api/interpreter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: `data=${encodeURIComponent(q)}`,
          signal: controller.signal
        });
        clearTimeout(timer);
        if (res.ok) {
          const data = await res.json();
          osmClinics = (data.elements || [])
            .map((el, idx) => {
              const cLat = el.lat || el.center?.lat;
              const cLon = el.lon || el.center?.lon;
              const name = el.tags?.name || el.tags?.['name:zh'] || '';
              if (!cLat || !cLon || !name) return null;
              const isHosp = el.tags?.amenity === 'hospital' || /醫院|Hospital/i.test(name);
              const isDerm = /皮膚|Derm|Skin/i.test(name) || /dermatology/i.test(el.tags?.['healthcare:speciality'] || '');
              const isPeds = /小兒|兒童|親子|Ped/i.test(name) || /paediatrics/i.test(el.tags?.['healthcare:speciality'] || '');
              const tags = [];
              if (isDerm) tags.push('皮膚科專科');
              if (isPeds) tags.push('親子友善');
              if (isHosp) tags.push('醫院門診');
              if (tags.length === 0) tags.push('友善診所');
              return {
                id: `osm_${el.id || idx}`,
                name,
                type: isHosp ? 'hospital' : 'clinic',
                tags,
                lat: cLat,
                lon: cLon,
                distanceKm: calcDistanceKm(loc.lat, loc.lon, cLat, cLon),
                address: el.tags?.['addr:full'] || el.tags?.['addr:street'] || (isZh ? '點擊導航查看詳細路線' : 'Tap Navigate for route'),
                phone: el.tags?.phone || '',
                note: isDerm
                  ? (isZh ? '鄰近皮膚專科醫療院所' : 'Nearby dermatology clinic')
                  : (isZh ? '鄰近門診／小兒過敏醫療院所' : 'Nearby allergy / pediatric clinic')
              };
            })
            .filter(Boolean);
        }
      } catch (e) {}

      // 合併並去除重複名稱，依距離由近到遠排序
      const seen = new Set();
      let merged = [...osmClinics, ...nearbyDirectory].filter((c) => {
        const key = c.name.replace(/\s+/g, '');
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });

      // 若完全查無資料（例如海外或離線），依使用者座標產生備援清單
      if (merged.length === 0) {
        merged = [
          {
            id: 'fb_1',
            name: isZh ? '鄰近皮膚專科診所（示意）' : 'Local Dermatology Clinic',
            type: 'clinic',
            tags: ['皮膚科專科', '親子友善'],
            lat: loc.lat + 0.008,
            lon: loc.lon + 0.006,
            distanceKm: 1.1,
            address: isZh ? '點擊導航開啟 Google Maps 搜尋「皮膚科」' : 'Open Maps to navigate',
            phone: '',
            note: isZh ? '網路受限時之備援顯示' : 'Offline backup directory'
          },
          {
            id: 'fb_2',
            name: isZh ? '區域綜合醫院 皮膚科／兒童過敏門診' : 'Regional Hospital Dermatology & Allergy',
            type: 'hospital',
            tags: ['醫院門診', '皮膚科專科', '親子友善'],
            lat: loc.lat - 0.012,
            lon: loc.lon + 0.010,
            distanceKm: 1.9,
            address: isZh ? '點擊導航開啟 Google Maps' : 'Open Maps to navigate',
            phone: '',
            note: isZh ? '適合中重度發作或需完整過敏檢測時就診' : 'Suitable for moderate-to-severe flare care'
          }
        ];
      }

      merged.sort((a, b) => (a.distanceKm ?? 99) - (b.distanceKm ?? 99));
      const finalList = merged.slice(0, 14);
      setClinics(finalList);
      renderMapMarkers(loc.lat, loc.lon, finalList);
      if (notify) {
        showToast(isZh ? `📍 已找到 ${finalList.length} 間鄰近皮膚科與過敏門診！` : `📍 Found ${finalList.length} nearby clinics!`);
      }
    } catch (e) {
      if (notify) showToast(isZh ? '定位搜尋失敗，請稍後重試' : 'Location search failed', 'error');
    }
    setLoadingMap(false);
  };

  // 切換到地圖分頁時才初始化 Leaflet，離開時確實銷毀釋放 DOM
  useEffect(() => {
    if (subTab !== 'map') {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markersRef.current = null;
      }
      return;
    }
    let mounted = true;
    const initLeaflet = async () => {
      if (!document.getElementById('l-css')) {
        const l = document.createElement('link');
        l.id = 'l-css';
        l.rel = 'stylesheet';
        l.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        document.head.appendChild(l);
      }
      if (!window.L) {
        const s = document.createElement('script');
        s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
        s.async = true;
        document.head.appendChild(s);
        await new Promise((r) => { s.onload = r; });
      }
      if (!mounted) return;
      const container = document.getElementById('ad-clinic-map');
      if (window.L && container && !mapRef.current) {
        mapRef.current = window.L.map('ad-clinic-map').setView([FALLBACK_COORDS.lat, FALLBACK_COORDS.lon], 13);
        window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(mapRef.current);
        markersRef.current = window.L.layerGroup().addTo(mapRef.current);
        await searchFriendlyClinics(false, false);
      }
    };
    initLeaflet();
    return () => {
      mounted = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markersRef.current = null;
      }
    };
  }, [subTab]);

  const filteredClinics = clinics.filter((c) => {
    if (clinicFilter === 'derm') return (c.tags || []).includes('皮膚科專科');
    if (clinicFilter === 'family') return (c.tags || []).includes('親子友善');
    if (clinicFilter === 'hospital') return c.type === 'hospital' || (c.tags || []).includes('醫院門診');
    return true;
  });

  const focusClinicOnMap = (c) => {
    setSelectedClinicId(c.id);
    if (mapRef.current) {
      mapRef.current.setView([c.lat, c.lon], 15, { animate: true });
    }
  };

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 space-y-5 relative">
      {/* 頁首標題卡 */}
      <div className="bg-white rounded-3xl p-4 shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            setActiveTab('play_edu');
            setView('dashboard');
          }}
          className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition shrink-0"
        >
          <ChevronLeft size={22} />
        </button>
        <div className="w-10 h-10 rounded-2xl bg-sky-50 text-sky-600 ring-1 ring-sky-100 flex items-center justify-center shrink-0">
          <BookOpen size={21} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-extrabold text-slate-900 leading-tight truncate">{ui.title}</h2>
          <p className="text-xs text-slate-500 mt-0.5 truncate">{t('tab_play_edu')}</p>
        </div>
        <button
          type="button"
          onClick={handlePrintEduBooklet}
          className="px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-extrabold flex items-center gap-1.5 transition shrink-0"
          title={isZh ? '列印／下載居家衛教資料包 (PDF)' : 'Print Care Booklet (PDF)'}
        >
          <Printer size={14} />
          <span className="hidden sm:inline">{isZh ? '衛教資料包' : 'Booklet'}</span>
        </button>
      </div>

      {/* 兩格極簡切換：AI 衛教知識庫 / 友善醫師地圖 */}
      <div className="grid grid-cols-2 gap-1.5 bg-slate-200/70 p-1.5 rounded-2xl">
        <button
          type="button"
          onClick={() => setSubTab('rag')}
          className={`py-2.5 rounded-xl text-sm font-extrabold flex items-center justify-center gap-1.5 transition ${
            subTab === 'rag' ? 'bg-white text-sky-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <BookOpen size={16} />
          <span>{ui.tabRag}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('map')}
          className={`py-2.5 rounded-xl text-sm font-extrabold flex items-center justify-center gap-1.5 transition ${
            subTab === 'map' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <MapPin size={16} />
          <span>{ui.tabMap}</span>
        </button>
      </div>

      {/* ================= 分頁 1：經確認之異膚衛教知識庫 (RAG) ================= */}
      {subTab === 'rag' && (
        <div className="space-y-5 animate-[fadeIn_0.25s_ease-out]">
          {/* RAG 衛教 AI 問答卡片 */}
          <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <Sparkles size={19} className="text-sky-600" />
                  {isZh ? 'AI 異膚照護衛教問答 (RAG)' : 'RAG-Grounded Atopic Care Q&A'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isZh ? 'AI 將優先檢索下方 6 篇經確認的基礎照護衛教知識回答，並附上引用來源。' : 'AI retrieves from the 6 verified care guides below and cites sources.'}
                </p>
              </div>
            </div>

            {/* 4 顆常見問題一鍵提問 */}
            <div className="flex flex-wrap gap-1.5">
              {QUICK_QUESTIONS.map((qq) => (
                <button
                  key={qq}
                  type="button"
                  disabled={isAsking}
                  onClick={() => handleAskRag(qq)}
                  className="text-xs font-bold px-3 py-1.5 rounded-full bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200/80 transition disabled:opacity-50"
                >
                  💬 {qq}
                </button>
              ))}
            </div>

            {/* 提問輸入列 */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAskRag();
              }}
              className="flex gap-2"
            >
              <MicButton onResult={(txt) => setQuestion((p) => (p ? `${p} ${txt}` : txt))} />
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={isZh ? '輸入想問的異膚照護問題（例如：流汗很癢怎麼辦？）' : 'Ask an atopic skin care question...'}
                className="flex-1 bg-slate-50/80 focus:bg-white border border-slate-200 px-3.5 py-3 rounded-xl text-sm outline-none focus:ring-2 focus:ring-sky-400"
              />
              <button
                type="submit"
                disabled={isAsking || !question.trim()}
                className="px-4 sm:px-5 py-3 bg-sky-600 hover:bg-sky-700 text-white font-extrabold rounded-xl text-sm shadow-sm transition disabled:opacity-50 shrink-0"
              >
                {isAsking ? '...' : (isZh ? '提問' : 'Ask')}
              </button>
            </form>

            {/* RAG 問答結果紀錄 */}
            {qaHistory.length > 0 && (
              <div className="space-y-3 pt-1 max-h-96 overflow-y-auto pr-1">
                {qaHistory.map((item) => (
                  <div key={item.id} className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/80 space-y-2.5 animate-[fadeIn_0.25s_ease-out]">
                    <div className="font-extrabold text-sm text-slate-900">🙋 {item.q}</div>

                    {item.redFlag && (
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-extrabold text-rose-700 flex items-center justify-between gap-2">
                        <span>🚨 {isZh ? '偵測到感染或嚴重警訊關鍵字，建議儘速就醫評估！' : 'Red-flag keyword detected — please consult a doctor promptly!'}</span>
                        <button
                          type="button"
                          onClick={() => setSubTab('map')}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] shrink-0"
                        >
                          {isZh ? '找皮膚科 →' : 'Clinics →'}
                        </button>
                      </div>
                    )}

                    <div className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed bg-white p-3.5 rounded-xl border border-slate-100">
                      {item.a}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-400">📚 {isZh ? '檢索依據：' : 'Sources:'}</span>
                        {item.citations.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setExpandedKbId(c.id)}
                            className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100 transition"
                          >
                            {c.icon} {c.title}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleSendToLine(`📚 異起舒膚｜DermaCare 衛教問答\nQ：${item.q}\n\n${item.a}`)
                        }
                        className="text-xs font-bold text-[#059669] hover:underline flex items-center gap-1 shrink-0"
                      >
                        <Share2 size={13} /> LINE
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 經確認之衛教知識卡片清單（手風琴折疊，保持清爽） */}
          <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <ShieldCheck size={18} className="text-teal-600" />
                {isZh ? '經確認之異膚居家照護百科（6 大主題）' : 'Verified Home Care Guides (6 Topics)'}
              </h3>
              <button
                type="button"
                onClick={handlePrintEduBooklet}
                className="text-xs font-extrabold text-sky-600 hover:underline flex items-center gap-1"
              >
                <Printer size={13} /> {isZh ? '匯出 A4 衛教資料包' : 'Print Booklet'}
              </button>
            </div>

            <div className="space-y-2">
              {VERIFIED_KB.map((kb) => {
                const isOpen = expandedKbId === kb.id;
                const isAlert = kb.id === 'kb_redflag';
                return (
                  <div
                    key={kb.id}
                    className={`rounded-2xl border transition overflow-hidden ${
                      isAlert
                        ? 'border-rose-200 bg-rose-50/40'
                        : isOpen
                        ? 'border-sky-200 bg-sky-50/40'
                        : 'border-slate-200/80 bg-slate-50/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedKbId(isOpen ? null : kb.id)}
                      className="w-full p-3.5 flex items-center justify-between gap-3 text-left"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-xl shrink-0">{kb.icon}</span>
                        <div className="min-w-0">
                          <div className={`font-extrabold text-sm leading-snug ${isAlert ? 'text-rose-800' : 'text-slate-900'}`}>
                            {kb.title}
                          </div>
                          <div className="text-[11px] font-bold text-slate-400 mt-0.5">{kb.category} · {kb.source}</div>
                        </div>
                      </div>
                      <span className="text-xs font-extrabold text-slate-400 shrink-0">{isOpen ? '▴' : '▾'}</span>
                    </button>
                    {isOpen && (
                      <div className="px-4 pb-4 pt-1 text-xs sm:text-sm text-slate-700 leading-relaxed border-t border-slate-200/50 bg-white/80">
                        {kb.summary}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="p-3 rounded-2xl bg-slate-50/80 border border-slate-200/80 text-xs text-slate-500 flex items-start gap-2">
              <AlertCircle size={15} className="text-slate-400 shrink-0 mt-0.5" />
              <span>{ui.disclaimer}</span>
            </div>
          </div>
        </div>
      )}

      {/* ================= 分頁 2：友善皮膚科醫師地圖 ================= */}
      {subTab === 'map' && (
        <div className="space-y-5 animate-[fadeIn_0.25s_ease-out]">
          {/* 地圖與定位卡片 */}
          <div className="bg-white p-5 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <MapPin size={19} className="text-emerald-600" />
                  {isZh ? '附近友善皮膚科與兒童過敏門診' : 'Nearby Dermatology & Pediatric Allergy Clinics'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isZh ? '結合即時定位搜尋鄰近皮膚專科與醫學中心，一鍵開啟導航。' : 'Locate nearby dermatology and allergy clinics with one-tap navigation.'}
                </p>
              </div>
              <button
                type="button"
                disabled={loadingMap}
                onClick={() => searchFriendlyClinics(true, true)}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm transition disabled:opacity-50 shrink-0"
              >
                {loadingMap ? (isZh ? '搜尋中...' : 'Searching...') : (isZh ? '📍 重新定位搜尋' : '📍 Locate Clinics')}
              </button>
            </div>

            <div className="relative w-full h-64 sm:h-72 rounded-2xl overflow-hidden bg-slate-100 border border-slate-200">
              <div id="ad-clinic-map" className="w-full h-full z-0" />
            </div>

            {/* 4 顆精簡篩選膠囊 */}
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: isZh ? `全部 (${clinics.length})` : `All (${clinics.length})` },
                { id: 'derm', label: isZh ? '皮膚科專科' : 'Dermatology' },
                { id: 'family', label: isZh ? '親子友善' : 'Child Friendly' },
                { id: 'hospital', label: isZh ? '醫院門診' : 'Hospital' }
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setClinicFilter(pill.id)}
                  className={`px-3 py-1 rounded-full text-xs font-extrabold border transition ${
                    clinicFilter === pill.id
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-emerald-50'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            {/* 診所與醫院列表 */}
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {filteredClinics.length === 0 ? (
                <div className="py-8 text-center text-xs sm:text-sm font-semibold text-slate-400 bg-slate-50/70 rounded-2xl border border-dashed border-slate-200">
                  {loadingMap
                    ? (isZh ? '正在定位與搜尋附近皮膚科...' : 'Searching nearby clinics...')
                    : (isZh ? '此分類暫無院所，請切換「全部」或點擊重新定位搜尋。' : 'No clinics in this filter.')}
                </div>
              ) : (
                filteredClinics.map((c) => {
                  const navOrigin = userCoords ? `${userCoords.lat},${userCoords.lon}` : '';
                  const navUrl = `https://www.google.com/maps/dir/?api=1${navOrigin ? `&origin=${navOrigin}` : ''}&destination=${c.lat},${c.lon}`;
                  const isSel = selectedClinicId === c.id;
                  return (
                    <div
                      key={c.id}
                      onClick={() => focusClinicOnMap(c)}
                      className={`p-3.5 rounded-2xl border transition cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isSel ? 'bg-emerald-50/70 border-emerald-300 ring-1 ring-emerald-200' : 'bg-slate-50/80 hover:bg-slate-100/80 border-slate-100'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-extrabold text-sm text-slate-900">{c.name}</span>
                          {c.distanceKm !== undefined && (
                            <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-white text-emerald-700 border border-emerald-200">
                              {c.distanceKm} km
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {(c.tags || []).map((tg, i) => (
                            <span key={i} className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-100">
                              {tg}
                            </span>
                          ))}
                        </div>
                        <div className="text-xs text-slate-500">{c.address}</div>
                        {c.note && <div className="text-[11px] font-semibold text-teal-700">💡 {c.note}</div>}
                      </div>

                      <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                        {c.phone && (
                          <a
                            href={`tel:${c.phone.replace(/[^0-9+*#]/g, '')}`}
                            className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-bold flex items-center gap-1 transition"
                          >
                            <Phone size={13} /> {isZh ? '致電' : 'Call'}
                          </a>
                        )}
                        <a
                          href={navUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm flex items-center gap-1 transition"
                        >
                          <Navigation size={13} /> {isZh ? '導航' : 'Go'}
                        </a>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* 回診前快速準備卡（無縫銜接模組 6 回診摘要與緊急處置） */}
          <div className="bg-white p-5 rounded-3xl shadow-[0_4px_20px_rgba(15,23,42,0.04)] border border-slate-100 space-y-3">
            <div className="font-extrabold text-sm sm:text-base text-slate-900 flex items-center gap-2">
              🩺 {isZh ? '看診前 30 秒準備清單' : 'Pre-Visit Quick Checklist'}
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {isZh
                ? '回診時建議帶著「Po-SCORAD 趨勢圖與回診摘要」以及「發作快照前後照片」，能讓皮膚科醫師在短時間內更精準掌握近期變化。'
                : 'Bring your Po-SCORAD trend summary and before/after flare snapshots to help your dermatologist review recent skin changes quickly.'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setView('ad_insights')}
                className="py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold shadow-sm flex items-center justify-center gap-1.5 transition"
              >
                <ClipboardList size={15} /> {isZh ? '開啟回診摘要報告 (PDF)' : 'Open Doctor Summary'}
              </button>
              <button
                type="button"
                onClick={() => setView('f7')}
                className="py-2.5 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-extrabold flex items-center justify-center gap-1.5 transition"
              >
                <AlertTriangle size={15} /> {isZh ? '出現嚴重過敏？前往緊急處置' : 'Severe Reaction? Emergency Aid'}
              </button>
            </div>
            <div className="p-3 rounded-2xl bg-slate-50/80 border border-slate-200/80 text-xs text-slate-500 flex items-start gap-2">
              <AlertCircle size={15} className="text-slate-400 shrink-0 mt-0.5" />
              <span>{ui.disclaimer}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* 🌌 沉靜夜幕星空（深色模式：左上月亮）＆ 晴朗藍天（淺色模式：右上太陽）背景元件 */
const SKY_STARS = [
  { x: 6, y: 14, s: 2, o: 0.85, d: 0.2, dur: 3.4 }, { x: 14, y: 26, s: 1.5, o: 0.65, d: 1.1, dur: 4.2 },
  { x: 22, y: 11, s: 2.4, o: 0.9, d: 0.7, dur: 3.8 }, { x: 31, y: 19, s: 1.5, o: 0.6, d: 2.1, dur: 4.8 },
  { x: 39, y: 9, s: 2, o: 0.8, d: 1.6, dur: 3.6 }, { x: 47, y: 16, s: 1.4, o: 0.55, d: 0.4, dur: 5.0 },
  { x: 54, y: 8, s: 2.6, o: 0.95, d: 2.5, dur: 3.2 }, { x: 63, y: 15, s: 1.6, o: 0.7, d: 0.9, dur: 4.4 },
  { x: 71, y: 10, s: 2.1, o: 0.85, d: 1.9, dur: 3.9 }, { x: 79, y: 18, s: 1.5, o: 0.6, d: 0.3, dur: 4.7 },
  { x: 87, y: 12, s: 2.5, o: 0.9, d: 2.8, dur: 3.5 }, { x: 94, y: 22, s: 1.6, o: 0.7, d: 1.3, dur: 4.1 },
  { x: 9, y: 38, s: 1.8, o: 0.7, d: 1.8, dur: 4.5 }, { x: 18, y: 45, s: 2.2, o: 0.85, d: 0.6, dur: 3.7 },
  { x: 27, y: 33, s: 1.4, o: 0.55, d: 2.3, dur: 5.1 }, { x: 35, y: 42, s: 1.9, o: 0.75, d: 1.0, dur: 4.0 },
  { x: 44, y: 29, s: 1.5, o: 0.6, d: 2.9, dur: 4.6 }, { x: 52, y: 36, s: 2.3, o: 0.85, d: 0.5, dur: 3.3 },
  { x: 61, y: 27, s: 1.4, o: 0.5, d: 1.7, dur: 5.2 }, { x: 69, y: 39, s: 2.0, o: 0.8, d: 2.4, dur: 3.8 },
  { x: 77, y: 31, s: 1.6, o: 0.65, d: 0.8, dur: 4.3 }, { x: 85, y: 43, s: 2.4, o: 0.9, d: 1.5, dur: 3.6 },
  { x: 93, y: 35, s: 1.5, o: 0.6, d: 2.6, dur: 4.9 }, { x: 5, y: 58, s: 2.1, o: 0.75, d: 0.9, dur: 4.1 },
  { x: 15, y: 66, s: 1.4, o: 0.5, d: 2.2, dur: 5.0 }, { x: 24, y: 55, s: 1.9, o: 0.75, d: 1.4, dur: 3.9 },
  { x: 33, y: 69, s: 2.3, o: 0.85, d: 0.1, dur: 3.5 }, { x: 42, y: 59, s: 1.5, o: 0.55, d: 2.7, dur: 4.8 },
  { x: 51, y: 64, s: 1.8, o: 0.7, d: 1.2, dur: 4.2 }, { x: 59, y: 53, s: 2.5, o: 0.9, d: 0.4, dur: 3.4 },
  { x: 68, y: 67, s: 1.5, o: 0.6, d: 2.0, dur: 4.6 }, { x: 76, y: 57, s: 2.0, o: 0.8, d: 1.1, dur: 3.7 },
  { x: 84, y: 65, s: 1.6, o: 0.65, d: 2.5, dur: 4.4 }, { x: 92, y: 54, s: 2.2, o: 0.85, d: 0.6, dur: 3.8 },
  { x: 8, y: 82, s: 1.5, o: 0.55, d: 1.7, dur: 4.9 }, { x: 19, y: 78, s: 2.0, o: 0.75, d: 0.3, dur: 3.6 },
  { x: 29, y: 88, s: 1.4, o: 0.5, d: 2.4, dur: 5.1 }, { x: 38, y: 80, s: 2.2, o: 0.8, d: 1.0, dur: 4.0 },
  { x: 48, y: 86, s: 1.6, o: 0.6, d: 2.1, dur: 4.5 }, { x: 58, y: 79, s: 1.9, o: 0.75, d: 0.8, dur: 3.9 },
  { x: 67, y: 89, s: 2.3, o: 0.85, d: 1.5, dur: 3.4 }, { x: 78, y: 82, s: 1.5, o: 0.6, d: 2.8, dur: 4.7 },
  { x: 88, y: 76, s: 2.1, o: 0.8, d: 0.5, dur: 3.8 }, { x: 95, y: 87, s: 1.5, o: 0.6, d: 1.9, dur: 4.3 },
  { x: 12, y: 94, s: 1.8, o: 0.65, d: 1.3, dur: 4.1 }, { x: 45, y: 47, s: 1.4, o: 0.5, d: 0.7, dur: 5.0 },
  { x: 73, y: 48, s: 1.8, o: 0.7, d: 2.2, dur: 4.2 }, { x: 26, y: 23, s: 1.6, o: 0.65, d: 1.5, dur: 4.6 },
  { x: 82, y: 25, s: 1.9, o: 0.75, d: 0.2, dur: 3.7 }, { x: 56, y: 21, s: 1.5, o: 0.6, d: 2.6, dur: 4.8 },
];

const SKY_SPARKLES = [
  { x: 20, y: 17, size: 10, d: 0.4, dur: 4.2 },
  { x: 76, y: 14, size: 11, d: 1.8, dur: 3.8 },
  { x: 89, y: 31, size: 9, d: 2.6, dur: 4.6 },
  { x: 14, y: 62, size: 9, d: 1.1, dur: 4.4 },
  { x: 84, y: 72, size: 10, d: 0.9, dur: 4.0 },
];

const SkyBackdrop = ({ darkMode }) => {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none overflow-hidden z-0 transition-all duration-500"
      style={{
        background: darkMode
          ? 'linear-gradient(165deg, #050d1a 0%, #09182e 42%, #0c2238 76%, #071524 100%)'
          : 'linear-gradient(180deg, #52a9f4 0%, #82c8fa 36%, #bce2fe 72%, #e8f5ff 100%)'
      }}
    >
      {darkMode ? (
        <>
          {/* 柔和深夜星雲微光（純星空，不含草木） */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 12% 16%, rgba(186, 230, 253, 0.10) 0%, transparent 34%), radial-gradient(circle at 82% 24%, rgba(45, 212, 191, 0.08) 0%, transparent 42%), radial-gradient(circle at 50% 82%, rgba(56, 189, 248, 0.07) 0%, transparent 48%)'
            }}
          />

          {/* 繁星點點 */}
          {SKY_STARS.map((st, idx) => (
            <span
              key={idx}
              className="absolute rounded-full bg-sky-100"
              style={{
                left: `${st.x}%`,
                top: `${st.y}%`,
                width: `${st.s}px`,
                height: `${st.s}px`,
                opacity: st.o,
                boxShadow: st.s >= 2 ? '0 0 6px rgba(186, 230, 253, 0.85)' : 'none',
                animation: `starTwinkle ${st.dur}s ease-in-out ${st.d}s infinite`
              }}
            />
          ))}

          {/* 少量微閃星芒 */}
          {SKY_SPARKLES.map((sp, idx) => (
            <svg
              key={idx}
              viewBox="0 0 24 24"
              className="absolute text-teal-100/90"
              style={{
                left: `${sp.x}%`,
                top: `${sp.y}%`,
                width: `${sp.size}px`,
                height: `${sp.size}px`,
                filter: 'drop-shadow(0 0 4px rgba(153, 246, 228, 0.8))',
                animation: `starTwinkle ${sp.dur}s ease-in-out ${sp.d}s infinite`
              }}
              fill="currentColor"
            >
              <path d="M12 1 L14.2 9.8 L23 12 L14.2 14.2 L12 23 L9.8 14.2 L1 12 L9.8 9.8 Z" />
            </svg>
          ))}

          {/* 🌙 左上角小巧微光弦月（位置避開頂部導覽列，不過大） */}
          <div
            className="absolute top-[86px] left-5 sm:top-[94px] sm:left-8 w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center"
            style={{ animation: 'celestialFloat 7s ease-in-out infinite' }}
          >
            <div
              className="absolute inset-0 rounded-full"
              style={{
                background: 'radial-gradient(circle, rgba(254, 243, 199, 0.34) 0%, rgba(186, 230, 253, 0.12) 52%, transparent 74%)',
                transform: 'scale(1.65)'
              }}
            />
            <svg
              viewBox="0 0 64 64"
              className="w-9 h-9 sm:w-10 sm:h-10 relative"
              style={{ filter: 'drop-shadow(0 0 10px rgba(254, 240, 138, 0.55))' }}
            >
              <defs>
                <linearGradient id="duskMoonGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#fffbeb" />
                  <stop offset="60%" stopColor="#fef08a" />
                  <stop offset="100%" stopColor="#fde047" />
                </linearGradient>
              </defs>
              <path
                d="M41.5 11.5C30.8 12.2 22.4 21.1 22.4 32c0 11.4 9.2 20.6 20.6 20.6 4.1 0 7.9-1.2 11.1-3.3-3.5 5.4-9.6 9-16.6 9-10.9 0-19.8-8.9-19.8-19.8 0-10.9 8.9-19.8 19.8-19.8 1.4 0 2.7.1 4 .4z"
                fill="url(#duskMoonGrad)"
              />
            </svg>
          </div>
        </>
      ) : (
        <>
          {/* 晴朗藍天柔和光感（純藍天，不含草木） */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 90% 15%, rgba(255, 251, 235, 0.55) 0%, rgba(254, 249, 195, 0.18) 28%, transparent 56%), radial-gradient(circle at 20% 80%, rgba(255, 255, 255, 0.35) 0%, transparent 50%)'
            }}
          />

          {/* ☀️ 右上角小巧溫暖太陽（位置避開頂部導覽列，不過大） */}
          <div
            className="absolute top-[86px] right-5 sm:top-[94px] sm:right-8 w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center"
            style={{ animation: 'celestialFloat 7s ease-in-out infinite' }}
          >
            <div
              className="absolute inset-0 rounded-full"
              style={{
                background: 'radial-gradient(circle, rgba(254, 240, 138, 0.65) 0%, rgba(253, 224, 71, 0.24) 52%, transparent 74%)',
                transform: 'scale(1.85)',
                animation: 'sunPulse 5s ease-in-out infinite'
              }}
            />
            <svg
              viewBox="0 0 64 64"
              className="w-10 h-10 sm:w-11 sm:h-11 relative"
              style={{ filter: 'drop-shadow(0 0 10px rgba(251, 191, 36, 0.55))' }}
            >
              <defs>
                <radialGradient id="daySunGrad" cx="42%" cy="38%" r="60%">
                  <stop offset="0%" stopColor="#fffbeb" />
                  <stop offset="55%" stopColor="#fde047" />
                  <stop offset="100%" stopColor="#f59e0b" />
                </radialGradient>
              </defs>
              <g stroke="#fef08a" strokeWidth="2.8" strokeLinecap="round" opacity="0.9">
                <line x1="32" y1="6" x2="32" y2="12" />
                <line x1="32" y1="52" x2="32" y2="58" />
                <line x1="6" y1="32" x2="12" y2="32" />
                <line x1="52" y1="32" x2="58" y2="32" />
                <line x1="13.6" y1="13.6" x2="17.9" y2="17.9" />
                <line x1="46.1" y1="46.1" x2="50.4" y2="50.4" />
                <line x1="50.4" y1="13.6" x2="46.1" y2="17.9" />
                <line x1="17.9" y1="46.1" x2="13.6" y2="50.4" />
              </g>
              <circle cx="32" cy="32" r="14" fill="url(#daySunGrad)" />
            </svg>
          </div>
        </>
      )}
    </div>
  );
};

export default function App() {
  const [lang, setLang] = useState('zh-TW'); 
  const t = (key) => i18n[lang]?.[key] || i18n['en-US']?.[key] || key;
  
  const [baseUser, setBaseUser] = useState(null);
  const [appUser, setAppUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [view, setView] = useState('home');
  const [activeTab, setActiveTab] = useState('home'); 
  const [loading, setLoading] = useState(true);
  const [appTheme, setAppTheme] = useState('teal');
  const [darkMode, setDarkMode] = useState(() => {
    try {
      const saved = localStorage.getItem('dermacare_dark_mode');
      return saved === null ? true : saved === 'true';
    } catch (e) { return true; }
  });

  const toggleDarkMode = () => {
    setDarkMode(prev => {
      const next = !prev;
      try { localStorage.setItem('dermacare_dark_mode', String(next)); } catch (e) {}
      return next;
    });
  };

  useEffect(() => {
    document.body.style.backgroundColor = darkMode ? '#050d1a' : '#82c8fa';
  }, [darkMode]);

  const tColor = THEMES[appTheme] || THEMES.teal;

const [toast, setToast] = useState({ visible: false, message: '', type: 'success' });
  const toastTimerRef = useRef(null);
  const cleaningAlertTimerRef = useRef(null);
  const audioCtxRef = useRef(null);

  // 🔓 首次點擊或按鍵時解鎖瀏覽器音效權限（確保 iPad / Safari / 手機正常發聲）
  useEffect(() => {
    const unlockAudio = () => {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
      if (audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  // 🔊 內建商業級提示音效（依訊息類型播放不同提示音）
  const playToastSound = (type = 'success') => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const now = ctx.currentTime;
      const playTone = (freq, startOffset, duration, waveType = 'sine', volume = 0.16) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = waveType;
        osc.frequency.setValueAtTime(freq, now + startOffset);

        gain.gain.setValueAtTime(0.0001, now + startOffset);
        gain.gain.linearRampToValueAtTime(volume, now + startOffset + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + duration + 0.02);
      };

      if (type === 'warning') {
        // 🔔 居家防蟎提醒／信箱通知：清脆雙音鈴聲
        playTone(783.99, 0, 0.22, 'sine', 0.22);       // G5
        playTone(1046.5, 0.14, 0.42, 'sine', 0.22);    // C6
      } else if (type === 'error') {
        // ⚠️ 錯誤提示：柔和低沉雙音
        playTone(329.63, 0, 0.16, 'triangle', 0.16);   // E4
        playTone(261.63, 0.13, 0.26, 'triangle', 0.16); // C4
      } else {
        // ✨ 成功訊息（登入、儲存等）：輕快上揚提示音
        playTone(587.33, 0, 0.16, 'sine', 0.15);       // D5
        playTone(880.0, 0.1, 0.32, 'sine', 0.15);      // A5
      }
    } catch (e) {
      // 瀏覽器阻擋播放時安靜略過，不影響介面運作
    }
  };

  const showToast = (message, type = 'success', duration = 3000) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    playToastSound(type);
    setToast({ visible: true, message, type });
    toastTimerRef.current = setTimeout(() => {
      setToast(prev => ({ ...prev, visible: false }));
    }, duration);
  };
  
  const [showLineSettings, setShowLineSettings] = useState(false);
  const [showSosConfirm, setShowSosConfirm] = useState(false);
  const [showInbox, setShowInbox] = useState(false);
  const [showMedicalID, setShowMedicalID] = useState(false);
  const [inboxMessages, setInboxMessages] = useState([]);
  const [lineApiUrl, setLineApiUrl] = useState('');
  const [lineBotLink, setLineBotLink] = useState('');

  useEffect(() => {
    document.title = t('appTitle');
  }, [lang]);

  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) { try { await signInWithCustomToken(auth, __initial_auth_token); } catch (tokenErr) { await signInAnonymously(auth); } } else { await signInAnonymously(auth); }
      } catch (e) {}
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => { setBaseUser(currentUser); setLoading(false); });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (profile) { setLineApiUrl(profile.lineApiUrl || ''); setLineBotLink(profile.lineBotLink || ''); if (profile.themeColor) setAppTheme(profile.themeColor); } else { setAppTheme('teal'); }
  }, [profile]);

  // 📬 登入進入主頁時：自動檢查「居家防蟎管理」狀態、寫入信箱並跳出提醒訊息
  useEffect(() => {
    if (!baseUser || !appUser) {
      setInboxMessages([]);
      setShowInbox(false);
      if (cleaningAlertTimerRef.current) clearTimeout(cleaningAlertTimerRef.current);
      return;
    }

    let isCancelled = false;

    const checkCleaningAndSyncInbox = async () => {
      try {
        const now = Date.now();
        const cleaningRef = doc(db, 'artifacts', appId, 'public', 'data', 'cleaning', appUser);
        const inboxRef = doc(db, 'artifacts', appId, 'public', 'data', 'inbox', appUser);

        const [cleanSnap, inboxSnap] = await Promise.all([getDoc(cleaningRef), getDoc(inboxRef)]);

        // 讀取清潔紀錄（與 F5 預設邏輯一致）
        let cleanData = {
          pillow: [now - 86400000 * 32, now - 86400000 * 16, now - 86400000 * 3],
          duvet: [now - 86400000 * 50, now - 86400000 * 22],
          pad: []
        };
        if (cleanSnap.exists()) {
          const d = cleanSnap.data();
          cleanData = { pillow: [], duvet: [], pad: [] };
          ['pillow', 'duvet', 'pad'].forEach(k => {
            if (Array.isArray(d[k])) cleanData[k] = d[k];
            else if (d[k]) cleanData[k] = [d[k]];
          });
        }

        const existingMsgs = inboxSnap.exists() && Array.isArray(inboxSnap.data().messages)
          ? inboxSnap.data().messages
          : [];

        const scheduleRules = [
          { key: 'pillow', days: 14 },
          { key: 'duvet', days: 21 },
          { key: 'pad', days: 28 }
        ];

        const activeAlerts = [];
        const newMessages = [];

        scheduleRules.forEach(({ key, days }) => {
          const arr = cleanData[key] || [];
          let alertObj = null;

          if (arr.length === 0) {
            alertObj = { itemKey: key, status: 'never', days: 0 };
          } else {
            const lastCleanMs = arr[arr.length - 1];
            const remain = days - Math.floor((now - lastCleanMs) / 86400000);
            if (remain <= 0) {
              alertObj = { itemKey: key, status: 'overdue', days: Math.abs(remain) };
            } else if (remain <= 3) {
              alertObj = { itemKey: key, status: 'soon', days: remain };
            }
          }

          if (alertObj) {
            activeAlerts.push(alertObj);
            // 若信箱中尚未有同項目且同狀態的未讀訊息，才新增一筆存入信箱（避免重複洗版）
            const alreadyUnread = existingMsgs.some(
              m => !m.read && m.itemKey === alertObj.itemKey && m.status === alertObj.status
            );
            if (!alreadyUnread) {
              newMessages.push({
                id: `${alertObj.itemKey}_${now}_${Math.random().toString(36).slice(2, 6)}`,
                ...alertObj,
                timestamp: now,
                read: false
              });
            }
          }
        });

        const mergedMessages = [...newMessages, ...existingMsgs].sort((a, b) => b.timestamp - a.timestamp);

        if (newMessages.length > 0) {
          await setDoc(inboxRef, { messages: mergedMessages }, { merge: true });
        }

        if (isCancelled) return;
        setInboxMessages(mergedMessages);

        // 延遲 2.2 秒跳出防蟎提醒（避免蓋掉「登入成功！」訊息）
        if (activeAlerts.length > 0) {
          cleaningAlertTimerRef.current = setTimeout(() => {
            const itemNames = activeAlerts.map(a => t(a.itemKey)).join('、');
            const alertToastText = lang.startsWith('zh')
              ? `居家防蟎提醒：${itemNames} 需要清洗，已存入信箱！`
              : `Home Care Alert: ${activeAlerts.map(a => t(a.itemKey)).join(', ')} need cleaning. Saved to Inbox!`;
            showToast(alertToastText, 'warning', 4500);
          }, 2200);
        }
      } catch (err) {
        console.warn('檢查防蟎提醒與信箱失敗:', err);
      }
    };

    checkCleaningAndSyncInbox();
    return () => {
      isCancelled = true;
      if (cleaningAlertTimerRef.current) clearTimeout(cleaningAlertTimerRef.current);
    };
  }, [baseUser, appUser]);

  // 📬 信箱操作函式（全部同步雲端）
  const saveInboxToCloud = async (nextMessages) => {
    setInboxMessages(nextMessages);
    if (!baseUser || !appUser) return;
    try {
      await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'inbox', appUser), { messages: nextMessages }, { merge: true });
    } catch (err) {}
  };

  const markMessageRead = (id) => {
    const updated = inboxMessages.map(m => (m.id === id ? { ...m, read: true } : m));
    saveInboxToCloud(updated);
  };

  const markAllMessagesRead = () => {
    const updated = inboxMessages.map(m => ({ ...m, read: true }));
    saveInboxToCloud(updated);
  };

  const deleteInboxMessage = (id) => {
    const updated = inboxMessages.filter(m => m.id !== id);
    saveInboxToCloud(updated);
    showToast(lang.startsWith('zh') ? '已刪除此則訊息' : 'Message deleted');
  };

  const clearReadMessages = () => {
    const updated = inboxMessages.filter(m => !m.read);
    saveInboxToCloud(updated);
    showToast(lang.startsWith('zh') ? '已清除所有已讀訊息' : 'Cleared read messages');
  };

  const clearAllMessages = () => {
    saveInboxToCloud([]);
    showToast(lang.startsWith('zh') ? '已清空信箱' : 'Inbox cleared');
  };

  const handleLogout = () => { setAppUser(null); setProfile(null); setActiveTab('home'); setView('home'); };

  const handleSendToLine = async (text) => {
    if (profile?.lineApiUrl) {
      try { await fetch(profile.lineApiUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: text, username: profile.username }) }); showToast(lang === 'zh-TW' || lang === 'zh-CN' ? '✅ 訊息已透過 API 傳送至 LINE 群組！' : '✅ Message sent via API!'); } 
      catch (err) { showToast(lang === 'zh-TW' || lang === 'zh-CN' ? '❌ API 傳送失敗，切換為分享模式。' : '❌ API failed.', 'error'); window.open(`https://line.me/R/msg/text/?${encodeURIComponent(text)}`, '_blank'); }
    } else { window.open(`https://line.me/R/msg/text/?${encodeURIComponent(text)}`, '_blank'); }
  };

  // 🚀 全站常駐 SOS 緊急求救執行函式
  const triggerSOS = async () => {
    showToast('🚨 ' + t('toast_sos_triggered'), 'success');

    const known = [profile?.airAllergy, profile?.foodAllergy, profile?.cosmeticAllergy].flat().filter(x => x && x !== 'none');
    const custom = [profile?.customAirAllergy, profile?.customFoodAllergy, profile?.customCosmeticAllergy].filter(x => x);
    const suspected = profile?.suspectedAllergy || '';

    const translateAllergen = (key) => t(key) !== key ? t(key) : key;
    const translatedKnown = known.map(translateAllergen);
    const baseAllergens = [...translatedKnown, ...custom].join(', ') || t('none');

    const sosPhrases = {
      'zh-TW': {
        suspectedPrefix: '疑似',
        lineMsg: (locUrl, allText) => `🆘【SOS 緊急求救】🆘\n\n我出現嚴重過敏反應！\n📍 定位：${locUrl}\n\n⚠️ 過敏原：${allText}\n\n請立即聯繫我或提供協助！`
      },
      'zh-CN': {
        suspectedPrefix: '疑似',
        lineMsg: (locUrl, allText) => `🆘【SOS 紧急求救】🆘\n\n我出现严重过敏反应！\n📍 定位：${locUrl}\n\n⚠️ 过敏原：${allText}\n\n请立即联系我或提供协助！`
      },
      'ja-JP': {
        suspectedPrefix: '疑い',
        lineMsg: (locUrl, allText) => `🆘【SOS 緊急要請】🆘\n\n重いアレルギー反応が発生しています！\n📍 位置情報：${locUrl}\n\n⚠️ アレルゲン：${allText}\n\n至急連絡または救助をお願いします！`
      },
      'ko-KR': {
        suspectedPrefix: '의심',
        lineMsg: (locUrl, allText) => `🆘【SOS 긴급 구조】🆘\n\n심각한 알레르기 반응이 발생했습니다!\n📍 위치: ${locUrl}\n\n⚠️ 알레르겐: ${allText}\n\n즉시 연락하거나 도움을 보내주세요!`
      },
      'es-ES': {
        suspectedPrefix: 'Sospecha',
        lineMsg: (locUrl, allText) => `🆘【SOS Emergencia】🆘\n\n¡Estoy teniendo una reacción alérgica grave!\n📍 Ubicación: ${locUrl}\n\n⚠️ Alérgenos: ${allText}\n\n¡Por favor contáctenme o envíen ayuda de inmediato!`
      },
      'fr-FR': {
        suspectedPrefix: 'Suspecté',
        lineMsg: (locUrl, allText) => `🆘【SOS Urgence】🆘\n\nJe fais une réaction allergique grave !\n📍 Position : ${locUrl}\n\n⚠️ Allergènes : ${allText}\n\nContactez-moi ou envoyez de l’aide immédiatement !`
      },
      'vi-VN': {
        suspectedPrefix: 'Nghi ngờ',
        lineMsg: (locUrl, allText) => `🆘【SOS Khẩn cấp】🆘\n\nTôi đang bị phản ứng dị ứng nghiêm trọng!\n📍 Vị trí: ${locUrl}\n\n⚠️ Dị nguyên: ${allText}\n\nVui lòng liên hệ hoặc hỗ trợ tôi ngay lập tức!`
      },
      'th-TH': {
        suspectedPrefix: 'สงสัย',
        lineMsg: (locUrl, allText) => `🆘【SOS ฉุกเฉิน】🆘\n\nฉันกำลังมีอาการแพ้อย่างรุนแรง!\n📍 ตำแหน่ง: ${locUrl}\n\n⚠️ สารก่อภูมิแพ้: ${allText}\n\nโปรดติดต่อหรือส่งความช่วยเหลือทันที!`
      },
      'en-US': {
        suspectedPrefix: 'Suspected',
        lineMsg: (locUrl, allText) => `🆘 【SOS Emergency】 🆘\n\nI am having a severe allergic reaction!\n📍 Location: ${locUrl}\n\n⚠️ Allergens: ${allText}\n\nPlease contact me or send help immediately!`
      }
    };

    const activeLang = lang || 'en-US';
    const phrase = sosPhrases[activeLang] || sosPhrases['en-US'];
    let allAllergens = baseAllergens;
    if (suspected) allAllergens += ` (${phrase.suspectedPrefix}: ${suspected})`;

    const hasNonAscii = (str) => /[^\x00-\x7F]/.test(str || '');
    const formatSpokenAllergens = (targetCode) => {
      const prefix = targetCode.split('-')[0].toLowerCase();
      if (prefix === 'fr') {
        const items = [...translatedKnown, ...custom]
          .map(x => hasNonAscii(x) ? 'un allergène' : x)
          .filter(Boolean);
        let out = items.length ? items.join(', ') : 'aucun';
        if (suspected) out += hasNonAscii(suspected) ? ', allergène suspecté' : `, suspecté ${suspected}`;
        return out;
      }
      if (prefix === 'vi') {
        const items = [...translatedKnown, ...custom]
          .map(x => hasNonAscii(x) ? 'dị nguyên' : x)
          .filter(Boolean);
        let out = items.length ? items.join(', ') : 'không có';
        if (suspected) out += hasNonAscii(suspected) ? ', nghi ngờ dị nguyên' : `, nghi ngờ ${suspected}`;
        return out;
      }
      if (prefix === 'th') {
        const items = [...translatedKnown, ...custom]
          .map(x => hasNonAscii(x) ? 'สารก่อภูมิแพ้' : x)
          .filter(Boolean);
        let out = items.length ? items.join(' และ ') : 'ไม่มี';
        if (suspected) out += hasNonAscii(suspected) ? ' และสงสัยสารก่อภูมิแพ้' : ` และสงสัย ${suspected}`;
        return out;
      }
      return allAllergens.replace(/\s*,\s*/g, '、');
    };

    const buildChunks = (targetCode) => {
      const speakAllergens = formatSpokenAllergens(targetCode);
      const map = {
        'zh-TW': [
          '緊急求救！我出現嚴重過敏反應。',
          `我的過敏原包括：${speakAllergens}。`,
          '請立即協助聯繫或送醫！'
        ],
        'zh-CN': [
          '紧急求救！我出现严重过敏反应。',
          `我的过敏原包括：${speakAllergens}。`,
          '请立即协助联系或送医！'
        ],
        'ja-JP': [
          '緊急です！重いアレルギー反応が起きています。',
          `アレルゲンは ${speakAllergens} です。`,
          'すぐに連絡または救急手配をお願いします！'
        ],
        'ko-KR': [
          '긴급 상황입니다! 심각한 알레르기 반응이 나타났습니다.',
          `알레르겐은 ${speakAllergens} 입니다.`,
          '즉시 연락하거나 도움을 요청해 주세요!'
        ],
        'es-ES': [
          'Emergencia. Estoy sufriendo una reacción alérgica grave.',
          `Mis alérgenos son: ${speakAllergens}.`,
          'Por favor pidan ayuda médica de inmediato.'
        ],
        'fr-FR': [
          'Urgence. Je fais une réaction allergique grave.',
          `Mes allergènes sont : ${speakAllergens}.`,
          'Appelez les secours ou aidez-moi immédiatement.'
        ],
        'vi-VN': [
          'Khẩn cấp. Tôi đang bị phản ứng dị ứng nghiêm trọng.',
          `Dị nguyên của tôi là: ${speakAllergens}.`,
          'Xin hãy gọi cấp cứu hoặc hỗ trợ ngay.'
        ],
        'th-TH': [
          'ฉุกเฉิน ฉันกำลังมีอาการแพ้อย่างรุนแรง',
          `สารก่อภูมิแพ้ของฉันคือ ${speakAllergens}`,
          'โปรดโทรเรียกรถพยาบาลหรือช่วยเหลือทันที'
        ],
        'en-US': [
          'Emergency. I am having a severe allergic reaction.',
          `My allergens are: ${speakAllergens}.`,
          'Please call emergency services or find medical help immediately.'
        ]
      };
      return (map[targetCode] || map['en-US']).filter(Boolean);
    };

    if (window.__dermaCareSosAudio) {
      try { window.__dermaCareSosAudio.pause(); } catch (e) {}
      window.__dermaCareSosAudio = null;
    }

    const popupWin = !profile?.lineApiUrl ? window.open('', '_blank') : null;

    // 取得已載入的語音清單（若尚未載入則等待最多 800ms）
    const getReadyVoices = async () => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
      const current = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      if (current.length > 0) return current;
      return await new Promise((resolve) => {
        let done = false;
        const finish = (list) => {
          if (!done) {
            done = true;
            resolve(list || []);
          }
        };
        const onChanged = () => {
          const v = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
          if (v.length > 0) finish(v);
        };
        try {
          window.speechSynthesis.addEventListener('voiceschanged', onChanged, { once: true });
        } catch (e) {}
        setTimeout(() => {
          try { window.speechSynthesis.removeEventListener('voiceschanged', onChanged); } catch (e) {}
          finish(window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : []);
        }, 800);
      });
    };

    const speakWithBrowser = (chunks, targetLang, voicesList) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window) || !chunks.length) return false;
      try {
        window.speechSynthesis.cancel();
        const baseLang = targetLang.split('-')[0].toLowerCase();
        const voiceObj =
          (voicesList || []).find(v => (v.lang || '').toLowerCase() === targetLang.toLowerCase()) ||
          (voicesList || []).find(v => (v.lang || '').toLowerCase().startsWith(baseLang + '-') || (v.lang || '').toLowerCase() === baseLang) ||
          null;

        chunks.forEach((chunk) => {
          const utter = new SpeechSynthesisUtterance(chunk);
          utter.volume = 1;
          utter.rate = voiceObj ? 0.92 : 0.96;
          utter.lang = voiceObj?.lang || targetLang;
          if (voiceObj) utter.voice = voiceObj;
          window.speechSynthesis.speak(utter);
        });
        return true;
      } catch (e) {
        return false;
      }
    };

    const playStreamChunk = (chunk, ttsLang) => new Promise((resolve) => {
      let settled = false;
      const finish = (ok) => {
        if (!settled) {
          settled = true;
          resolve(ok);
        }
      };
      try {
        const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(ttsLang)}&q=${encodeURIComponent(chunk)}`;
        const audio = new Audio(url);
        window.__dermaCareSosAudio = audio;
        audio.volume = 1;
        const timer = setTimeout(() => finish(false), 6000);
        audio.onended = () => { clearTimeout(timer); finish(true); };
        audio.onerror = () => { clearTimeout(timer); finish(false); };
        const p = audio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => { clearTimeout(timer); finish(false); });
        }
      } catch (e) {
        finish(false);
      }
    });

    const ttsShortMap = {
      'zh-TW': 'zh-TW',
      'zh-CN': 'zh-CN',
      'ja-JP': 'ja',
      'ko-KR': 'ko',
      'es-ES': 'es',
      'fr-FR': 'fr',
      'vi-VN': 'vi',
      'th-TH': 'th',
      'en-US': 'en'
    };
    const ttsTl = ttsShortMap[activeLang] || activeLang.split('-')[0] || 'en';
    const finalChunks = buildChunks(activeLang);
    const basePrefix = activeLang.split('-')[0].toLowerCase();
    const voicesList = await getReadyVoices();
    const hasLocalVoice = voicesList.some(v => (v.lang || '').toLowerCase().startsWith(basePrefix));

    if (hasLocalVoice) {
      speakWithBrowser(finalChunks, activeLang, voicesList);
    } else {
      // 測試第一段串流是否真的能播放；若被環境/瀏覽器阻擋（00:22～00:25 狀況），立即改用瀏覽器朗讀確保一定有聲音
      const firstOk = await playStreamChunk(finalChunks[0], ttsTl);
      if (firstOk) {
        for (let i = 1; i < finalChunks.length; i++) {
          const ok = await playStreamChunk(finalChunks[i], ttsTl);
          if (!ok) {
            speakWithBrowser(finalChunks.slice(i), activeLang, voicesList);
            break;
          }
        }
      } else {
        speakWithBrowser(finalChunks, activeLang, voicesList);
      }
      window.__dermaCareSosAudio = null;
    }

    const sendSOSMsg = (lat, lon) => {
      const locText = `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;
      const msg = phrase.lineMsg(locText, allAllergens);
      if (profile?.lineApiUrl) {
        handleSendToLine(msg);
      } else {
        const lineUrl = `https://line.me/R/msg/text/?${encodeURIComponent(msg)}`;
        if (popupWin && !popupWin.closed) {
          try { popupWin.location.href = lineUrl; } catch (e) { window.open(lineUrl, '_blank'); }
        } else {
          window.open(lineUrl, '_blank');
        }
      }
    };

    const { lat, lon } = await getSmartLocation(true);
    sendSOSMsg(lat, lon);
  };

  const addExp = async (points) => {
    if (!profile || !baseUser) return;
    const newExp = (profile.exp || 0) + points;
    setProfile(prev => ({ ...prev, exp: newExp }));
    try { await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'profiles', profile.username), { exp: newExp }, { merge: true }); } catch(e) {}
  };

  const ToastNotification = () => {
    if (!toast.visible) return null;
    const isError = toast.type === 'error';
    const isWarning = toast.type === 'warning';
    const bgClass = isError ? 'bg-rose-500' : isWarning ? 'bg-amber-600' : 'bg-slate-900';
    const icon = isError ? '⚠️' : isWarning ? '🔔' : '✨';
    return (
      <div className="fixed top-24 left-1/2 transform -translate-x-1/2 z-50 w-[92%] max-w-lg flex justify-center pointer-events-none animate-[bounceIn_0.3s_ease-out]">
        <div className={`px-6 py-3 rounded-2xl shadow-xl text-white font-bold flex items-center gap-2 text-sm sm:text-base ${bgClass}`}>
          <span className="shrink-0">{icon}</span>
          <span>{toast.message}</span>
        </div>
      </div>
    );
  };

  const contextValue = {
    lang, setLang, t, baseUser, appUser, setAppUser, profile, setProfile, view, setView, activeTab, setActiveTab,
    appTheme, setAppTheme, tColor, darkMode, toggleDarkMode, showToast, showLineSettings, setShowLineSettings,
    showSosConfirm, setShowSosConfirm, triggerSOS,
    showInbox, setShowInbox, showMedicalID, setShowMedicalID, inboxMessages,
    markMessageRead, markAllMessagesRead, deleteInboxMessage, clearReadMessages, clearAllMessages,
    lineApiUrl, setLineApiUrl, lineBotLink, setLineBotLink, handleLogout, handleSendToLine, addExp, db, appId
  };

  if (loading) {
    return (
      <div
        className={`min-h-screen flex items-center justify-center font-bold ${darkMode ? 'text-sky-100' : 'text-sky-900'}`}
        style={{
          background: darkMode
            ? 'linear-gradient(165deg, #050d1a 0%, #09182e 50%, #0c2238 100%)'
            : 'linear-gradient(180deg, #52a9f4 0%, #82c8fa 45%, #e8f5ff 100%)'
        }}
      >
        Loading...
      </div>
    );
  }

  return (
    <AppContext.Provider value={contextValue}>
      <div className={`min-h-screen relative font-sans antialiased transition-colors duration-500 ${darkMode ? 'dark-theme text-slate-100' : 'light-theme text-slate-800'}`}>
        <SkyBackdrop darkMode={darkMode} />
        <style>{`
          @keyframes bounceIn { 0% { transform: translate(-50%, -100%); opacity: 0; } 60% { transform: translate(-50%, 10%); opacity: 1; } 100% { transform: translate(-50%, 0); opacity: 1; } }
          @keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
          @keyframes starTwinkle { 0%, 100% { opacity: 0.35; transform: scale(0.92); } 50% { opacity: 1; transform: scale(1.18); } }
          @keyframes celestialFloat { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-4px); } }
          @keyframes sunPulse { 0%, 100% { opacity: 0.78; transform: scale(1.75); } 50% { opacity: 1; transform: scale(2.0); } }

          /* ☀️ 淺色模式：晴朗藍天琉璃舒膚風格（Light Sky Theme） */
          .light-theme { color-scheme: light; }
          .light-theme header {
            background-color: rgba(255, 255, 255, 0.76) !important;
            backdrop-filter: blur(18px) saturate(140%);
            -webkit-backdrop-filter: blur(18px) saturate(140%);
            border-color: rgba(255, 255, 255, 0.85) !important;
            box-shadow: 0 6px 24px rgba(14, 116, 144, 0.10) !important;
          }
          /* 🗂️ 淺色模式：底部凸起頁籤造型 */
          .light-theme .folder-tab-bar {
            background: linear-gradient(to top, rgba(226, 236, 248, 0.88) 0%, rgba(226, 236, 248, 0.45) 55%, transparent 100%);
          }
          .light-theme .folder-tab-inactive {
            background-color: rgba(220, 228, 242, 0.92);
            color: #5b677a;
            border: 1px solid rgba(186, 200, 222, 0.95);
            border-bottom: none;
            box-shadow: inset 0 -2px 6px rgba(100, 116, 139, 0.08);
          }
          .light-theme .folder-tab-inactive:hover {
            background-color: rgba(235, 241, 250, 0.96);
            color: #334155;
          }
          .light-theme .folder-tab-active {
            background-color: rgba(255, 255, 255, 0.98);
            border: 1px solid rgba(203, 213, 225, 0.9);
            border-bottom: none;
            box-shadow: 0 -6px 18px rgba(14, 116, 144, 0.14);
          }
          .light-theme .folder-tab-active-default { color: #0f766e; }
          .light-theme .folder-tab-active-rose { color: #e11d48; }
          .light-theme .folder-tab-active-violet { color: #7c3aed; }
          .light-theme .folder-tab-active-emerald { color: #059669; }
          .light-theme .bg-white {
            background-color: rgba(255, 255, 255, 0.82) !important;
            backdrop-filter: blur(14px) saturate(130%);
            -webkit-backdrop-filter: blur(14px) saturate(130%);
            border-color: rgba(255, 255, 255, 0.90) !important;
            box-shadow: 0 10px 28px rgba(14, 116, 144, 0.10), inset 0 1px 0 rgba(255, 255, 255, 0.92);
          }
          .light-theme button.bg-white:hover {
            background-color: rgba(255, 255, 255, 0.94) !important;
            border-color: rgba(125, 211, 252, 0.95) !important;
            box-shadow: 0 14px 32px rgba(14, 165, 233, 0.18), inset 0 1px 0 rgba(255, 255, 255, 1);
          }
          .light-theme .fixed .bg-white { background-color: rgba(255, 255, 255, 0.96) !important; }
          .light-theme img.bg-white, .light-theme .bg-black .bg-white { background-color: #ffffff !important; backdrop-filter: none !important; }
          .light-theme .bg-\\[\\#F4F7FA\\] { background-color: transparent !important; }

          /* 🌌 深色模式：E 款沉靜夜幕星空舒緩風格（Soothing Dusk Theme） */
          .dark-theme { color-scheme: dark; }
          .dark-theme header {
            background-color: rgba(8, 20, 38, 0.72) !important;
            backdrop-filter: blur(18px) saturate(140%);
            -webkit-backdrop-filter: blur(18px) saturate(140%);
            border-color: rgba(94, 234, 212, 0.16) !important;
            box-shadow: 0 8px 28px rgba(2, 8, 23, 0.45) !important;
          }
          /* 🗂️ 深色模式：底部凸起頁籤造型（配合夜幕星空玻璃感） */
          .dark-theme .folder-tab-bar {
            background: linear-gradient(to top, rgba(5, 13, 26, 0.92) 0%, rgba(5, 13, 26, 0.45) 55%, transparent 100%);
          }
          .dark-theme .folder-tab-inactive {
            background-color: rgba(13, 28, 50, 0.88);
            color: #8ea7c2;
            border: 1px solid rgba(125, 211, 252, 0.18);
            border-bottom: none;
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
          }
          .dark-theme .folder-tab-inactive:hover {
            background-color: rgba(19, 39, 68, 0.94);
            color: #cbd5e1;
          }
          .dark-theme .folder-tab-active {
            background-color: rgba(21, 45, 76, 0.96);
            border: 1px solid rgba(94, 234, 212, 0.48);
            border-bottom: none;
            backdrop-filter: blur(16px);
            -webkit-backdrop-filter: blur(16px);
            box-shadow: 0 -6px 22px rgba(20, 184, 166, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.14);
          }
          .dark-theme .folder-tab-active-default { color: #5eead4; }
          .dark-theme .folder-tab-active-rose {
            color: #fda4af;
            border-color: rgba(251, 113, 133, 0.55);
            box-shadow: 0 -6px 22px rgba(244, 63, 94, 0.26), inset 0 1px 0 rgba(255, 255, 255, 0.14);
          }
          .dark-theme .folder-tab-active-violet {
            color: #c4b5fd;
            border-color: rgba(167, 139, 250, 0.55);
            box-shadow: 0 -6px 22px rgba(139, 92, 246, 0.26), inset 0 1px 0 rgba(255, 255, 255, 0.14);
          }
          .dark-theme .folder-tab-active-emerald {
            color: #6ee7b7;
            border-color: rgba(52, 211, 153, 0.55);
            box-shadow: 0 -6px 22px rgba(16, 185, 129, 0.26), inset 0 1px 0 rgba(255, 255, 255, 0.14);
          }
          .dark-theme .bg-white {
            background-color: rgba(12, 27, 48, 0.72) !important;
            backdrop-filter: blur(16px) saturate(135%);
            -webkit-backdrop-filter: blur(16px) saturate(135%);
            border-color: rgba(125, 211, 252, 0.18) !important;
            box-shadow: 0 10px 32px rgba(2, 8, 23, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.06);
          }
          .dark-theme button.bg-white:hover {
            background-color: rgba(17, 37, 64, 0.84) !important;
            border-color: rgba(94, 234, 212, 0.42) !important;
            box-shadow: 0 12px 34px rgba(20, 184, 166, 0.18), 0 0 18px rgba(56, 189, 248, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.10);
          }
          .dark-theme .fixed .bg-white { background-color: rgba(10, 23, 42, 0.94) !important; }
          .dark-theme img.bg-white, .dark-theme .bg-black .bg-white { background-color: #ffffff !important; backdrop-filter: none !important; }
          .dark-theme .bg-black .text-gray-800 { color: #1e293b !important; }
          .dark-theme .bg-\\[\\#F4F7FA\\] { background-color: transparent !important; }
          .dark-theme .bg-slate-50, .dark-theme .bg-slate-50\\/80, .dark-theme .bg-slate-50\\/70, .dark-theme .bg-gray-50 { background-color: rgba(19, 39, 66, 0.58) !important; }
          .dark-theme .bg-slate-100, .dark-theme .bg-slate-100\\/80, .dark-theme .bg-slate-200\\/70, .dark-theme .bg-gray-100 { background-color: rgba(24, 47, 78, 0.74) !important; }
          .dark-theme .bg-slate-200, .dark-theme .bg-gray-200 { background-color: rgba(38, 66, 102, 0.85) !important; }
          .dark-theme .bg-slate-900 { background-color: rgba(15, 34, 58, 0.88) !important; border: 1px solid rgba(94, 234, 212, 0.24); }

          .dark-theme .hover\\:bg-slate-50:hover, .dark-theme .hover\\:bg-slate-50\\/70:hover, .dark-theme .hover\\:bg-slate-50\\/80:hover { background-color: rgba(20, 44, 74, 0.82) !important; }
          .dark-theme .hover\\:bg-slate-100:hover, .dark-theme .hover\\:bg-slate-100\\/70:hover, .dark-theme .hover\\:bg-slate-100\\/80:hover, .dark-theme .hover\\:bg-slate-200:hover, .dark-theme .hover\\:bg-gray-100:hover { background-color: rgba(32, 60, 96, 0.9) !important; }
          .dark-theme .hover\\:bg-slate-800:hover { background-color: rgba(30, 58, 92, 0.95) !important; }

          .dark-theme .text-slate-900, .dark-theme .text-slate-800, .dark-theme .text-gray-800 { color: #f0f9ff !important; }
          .dark-theme .text-slate-700, .dark-theme .text-gray-700 { color: #cbd5e1 !important; }
          .dark-theme .text-slate-600, .dark-theme .text-slate-500, .dark-theme .text-gray-600, .dark-theme .text-gray-500 { color: #93adc6 !important; }
          .dark-theme .hover\\:text-slate-900:hover { color: #ffffff !important; }

          .dark-theme .border-slate-100, .dark-theme .border-slate-100\\/90, .dark-theme .border-slate-200, .dark-theme .border-slate-200\\/70, .dark-theme .border-slate-200\\/80, .dark-theme .border-slate-200\\/90, .dark-theme .border-gray-100, .dark-theme .border-gray-200 { border-color: rgba(125, 211, 252, 0.16) !important; }
          .dark-theme .border-white { border-color: rgba(148, 163, 184, 0.28) !important; }

          /* 夜幕微光徽章與狀態色塊適配 */
          .dark-theme .bg-blue-50, .dark-theme .bg-blue-50\\/80 { background-color: rgba(56, 189, 248, 0.16) !important; }
          .dark-theme .text-blue-600, .dark-theme .text-blue-800, .dark-theme .text-blue-900 { color: #7dd3fc !important; }
          .dark-theme .border-blue-100, .dark-theme .ring-blue-100 { border-color: rgba(56, 189, 248, 0.34) !important; --tw-ring-color: rgba(56, 189, 248, 0.34) !important; }

          .dark-theme .bg-emerald-50, .dark-theme .bg-emerald-50\\/70, .dark-theme .bg-emerald-100 { background-color: rgba(45, 212, 191, 0.15) !important; }
          .dark-theme .text-emerald-600, .dark-theme .text-emerald-800, .dark-theme .text-emerald-900, .dark-theme .text-emerald-950 { color: #5eead4 !important; }
          .dark-theme .border-emerald-100, .dark-theme .ring-emerald-100 { border-color: rgba(45, 212, 191, 0.34) !important; --tw-ring-color: rgba(45, 212, 191, 0.34) !important; }

          .dark-theme .bg-violet-50 { background-color: rgba(167, 139, 250, 0.18) !important; }
          .dark-theme .text-violet-600 { color: #c4b5fd !important; }
          .dark-theme .ring-violet-100 { --tw-ring-color: rgba(167, 139, 250, 0.34) !important; }

          .dark-theme .bg-amber-50, .dark-theme .bg-amber-50\\/70, .dark-theme .bg-amber-100, .dark-theme .bg-yellow-50 { background-color: rgba(251, 191, 36, 0.15) !important; }
          .dark-theme .text-amber-600, .dark-theme .text-amber-700, .dark-theme .text-amber-800, .dark-theme .text-amber-900, .dark-theme .text-yellow-800 { color: #fcd34d !important; }
          .dark-theme .border-amber-200, .dark-theme .border-amber-200\\/70, .dark-theme .ring-amber-100 { border-color: rgba(251, 191, 36, 0.34) !important; --tw-ring-color: rgba(251, 191, 36, 0.34) !important; }

          .dark-theme .bg-sky-50 { background-color: rgba(56, 189, 248, 0.18) !important; }
          .dark-theme .text-sky-600 { color: #7dd3fc !important; }
          .dark-theme .ring-sky-100 { --tw-ring-color: rgba(56, 189, 248, 0.34) !important; }

          .dark-theme .bg-rose-50, .dark-theme .bg-rose-50\\/70, .dark-theme .bg-rose-100 { background-color: rgba(251, 113, 133, 0.16) !important; }
          .dark-theme .text-rose-600, .dark-theme .text-rose-700, .dark-theme .text-rose-800, .dark-theme .text-rose-900, .dark-theme .text-rose-950 { color: #fda4af !important; }
          .dark-theme .border-rose-100, .dark-theme .border-rose-200, .dark-theme .ring-rose-100 { border-color: rgba(251, 113, 133, 0.34) !important; --tw-ring-color: rgba(251, 113, 133, 0.34) !important; }

          .dark-theme .bg-indigo-50, .dark-theme .bg-indigo-50\\/40 { background-color: rgba(129, 140, 248, 0.16) !important; }
          .dark-theme .text-indigo-600, .dark-theme .text-indigo-700 { color: #a5b4fc !important; }
          .dark-theme .border-indigo-100, .dark-theme .ring-indigo-100 { border-color: rgba(129, 140, 248, 0.34) !important; --tw-ring-color: rgba(129, 140, 248, 0.34) !important; }

          .dark-theme .bg-teal-50 { background-color: rgba(45, 212, 191, 0.16) !important; }
          .dark-theme .text-teal-600, .dark-theme .text-teal-700, .dark-theme .text-teal-800 { color: #5eead4 !important; }
          .dark-theme .border-teal-100, .dark-theme .border-teal-200\\/80 { border-color: rgba(45, 212, 191, 0.34) !important; }

          .dark-theme .bg-purple-50 { background-color: rgba(192, 132, 252, 0.16) !important; }
          .dark-theme .text-purple-600, .dark-theme .text-purple-800 { color: #d8b4fe !important; }
          .dark-theme .border-purple-100 { border-color: rgba(192, 132, 252, 0.34) !important; }

          /* 輸入框與圖表深色適配 */
          .dark-theme input[type="text"], .dark-theme input[type="password"], .dark-theme input[type="date"], .dark-theme input[type="datetime-local"], .dark-theme input[type="number"], .dark-theme select, .dark-theme textarea {
            background-color: rgba(8, 20, 38, 0.85) !important;
            border-color: rgba(125, 211, 252, 0.22) !important;
            color: #f0f9ff !important;
          }
          .dark-theme input::placeholder { color: #64748b !important; }
          .dark-theme .recharts-cartesian-axis-tick-value, .dark-theme .recharts-polar-angle-axis-tick-value { fill: #93adc6 !important; }
          .dark-theme .recharts-cartesian-grid line, .dark-theme .recharts-polar-grid line { stroke: rgba(125, 211, 252, 0.14) !important; }
          .dark-theme .recharts-default-tooltip { background-color: rgba(8, 20, 38, 0.95) !important; border: 1px solid rgba(94, 234, 212, 0.3) !important; color: #f0f9ff !important; }
        `}</style>
        <TopBar showBack={view !== 'home' && view !== 'login' && view !== 'register'} />
        <LineSettingsModal />
        <SOSConfirmModal />
        <InboxModal />
        <MedicalIDModal />
        <ToastNotification />
        <main key={view} className={`relative z-10 ${appUser ? 'pb-32' : 'pb-10'} animate-[fadeIn_0.4s_ease-out_forwards]`}>
          {view === 'home' && <HomeView />}
          {view === 'login' && <LoginView />}
          {view === 'register' && <ProfileFormView isEdit={false} />}
          {view === 'profile' && <ProfileFormView isEdit={true} />}
          {view === 'dashboard' && <DashboardView />}
          {view === 'f2' && <F2ImageRecView />}
          {view === 'f3' && <F3HubView />}
          {view === 'f4' && <F4LogsView />}
          {view === 'f5' && <F5EnvironmentView />}
          {view === 'f6' && <F6GPSView />}
          {view === 'f7' && <F7EmergencyView />}
          {view === 'ad_footprint' && <ADF1FootprintView />}
          {view === 'ad_flare' && <ADF2FlareSnapshotView />}
          {view === 'ad_poscorad' && <ADF3PoScoradMedsView />}
          {view === 'ad_quests' && <ADF4GamificationView />}
          {view === 'ad_env' && <ADF5EnvGuardView />}
          {view === 'ad_insights' && <ADF6InsightsView />}
          {view === 'ad_edu' && <ADF7EduClinicView />}
        </main>
        <BottomBar />
      </div>
    </AppContext.Provider>
  );
}
