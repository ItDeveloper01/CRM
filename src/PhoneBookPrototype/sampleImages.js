// PROTOTYPE: draws plain SPECIMEN images for the sample documents (no real designs, emblems or logos).
// The passport has a machine-readable strip with valid check digits, and the Aadhaar and PAN numbers
// are valid test numbers, so the images can be uploaded to test auto-read.
import { mrzCheckDigit } from "./documentParsers";

const W = 1000;
const H = 640;
const isTest = typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent || "");

function canvas(w = W, h = H) {
  if (isTest || typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext && c.getContext("2d");
  return ctx ? { c, ctx } : null;
}

function frame(ctx, title, w = W, h = H) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);
  ctx.fillStyle = "#b91c1c";
  ctx.fillRect(0, 0, w, 56);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 24px Arial";
  ctx.fillText("SPECIMEN · SAMPLE FOR TESTING · NOT A REAL DOCUMENT", 24, 37);
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 34px Arial";
  ctx.fillText(title, 40, 112);
}

function photo(ctx, x, y, w, h, initials) {
  ctx.fillStyle = "#e2e8f0";
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "#94a3b8";
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h * 0.36, w * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + h * 0.98, w * 0.42, h * 0.36, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = "#475569";
  ctx.font = `bold ${Math.round(w * 0.16)}px Arial`;
  ctx.textAlign = "center";
  ctx.fillText(initials, x + w / 2, y + h * 0.4 + w * 0.05);
  ctx.textAlign = "left";
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(-0.6);
  ctx.fillStyle = "rgba(185,28,28,0.35)";
  ctx.font = `bold ${Math.round(w * 0.15)}px Arial`;
  ctx.textAlign = "center";
  ctx.fillText("SPECIMEN", 0, 0);
  ctx.restore();
}

function rows(ctx, x, y, list, gap = 52) {
  list.forEach(([label, value], i) => {
    ctx.fillStyle = "#64748b";
    ctx.font = "18px Arial";
    ctx.fillText(label, x, y + i * gap);
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 26px Arial";
    ctx.fillText(value || "", x, y + i * gap + 26);
  });
}

const initialsOf = (p) => `${(p.firstName || "?")[0]}${(p.lastName || "")[0] || ""}`.toUpperCase();
const fullNameOf = (p) => [p.firstName, p.lastName].filter(Boolean).join(" ");
const slash = (dmy) => String(dmy || "").replace(/-/g, "/");
const yymmdd = (dmy) => {
  const [d, m, y] = String(dmy || "").split("-");
  return y && m && d ? `${y.slice(2)}${m}${d}` : "<<<<<<";
};
const mrzText = (s) => String(s || "").toUpperCase().replace(/[^A-Z ]/g, "").trim().replace(/\s+/g, "<");

export function passportMrz(f) {
  const line1 = `P<${f.nationality || "IND"}${mrzText(f.surname)}<<${mrzText(f.givenNames)}`.padEnd(44, "<").slice(0, 44);
  const num = String(f.number || "").toUpperCase().padEnd(9, "<").slice(0, 9);
  const dob = yymmdd(f.dateOfBirth);
  const exp = yymmdd(f.dateOfExpiry);
  const personal = "<".repeat(14);
  const part = `${num}${mrzCheckDigit(num)}`;
  const dobPart = `${dob}${mrzCheckDigit(dob)}`;
  const expPart = `${exp}${mrzCheckDigit(exp)}`;
  const perPart = `${personal}${mrzCheckDigit(personal)}`;
  const finalCheck = mrzCheckDigit(part + dobPart + expPart + perPart);
  const sex = f.gender === "Female" ? "F" : f.gender === "Male" ? "M" : "<";
  return [line1, `${part}${f.nationality || "IND"}${dobPart}${sex}${expPart}${perPart}${finalCheck}`];
}

function drawPassport(f, person) {
  const k = canvas();
  if (!k) return "";
  const { c, ctx } = k;
  frame(ctx, "PASSPORT · data page (sample)");
  photo(ctx, 40, 140, 220, 280, initialsOf(person));
  rows(ctx, 300, 150, [
    ["Passport No.", f.number],
    ["Surname", f.surname],
    ["Given names", f.givenNames],
    ["Date of birth", slash(f.dateOfBirth)],
    ["Place of issue", String(f.placeOfIssue || "").toUpperCase()],
  ], 50);
  rows(ctx, 650, 150, [
    ["Nationality", f.nationality || "IND"],
    ["Sex", f.gender === "Female" ? "F" : "M"],
    ["Date of issue", slash(f.dateOfIssue)],
    ["Date of expiry", slash(f.dateOfExpiry)],
  ], 50);
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(20, 470, W - 40, 150);
  ctx.fillStyle = "#000000";
  ctx.font = "bold 36px 'Courier New', monospace";
  passportMrz(f).forEach((line, i) => ctx.fillText(line, 30, 530 + i * 60));
  return c.toDataURL("image/png");
}

function drawAadhaar(f, person, side) {
  const k = canvas();
  if (!k) return "";
  const { c, ctx } = k;
  frame(ctx, side === "back" ? "AADHAAR · back (sample)" : "AADHAAR · front (sample)");
  if (side === "back") {
    // Address over two lines: street part, then city / state / PIN
    const parts = String(f.address || "Flat 12, Sample Society, Kothrud, Pune, Maharashtra 411038").split(",").map((x) => x.trim());
    const cut = Math.max(1, parts.length - 2);
    ctx.fillStyle = "#64748b";
    ctx.font = "22px Arial";
    ctx.fillText("Address:", 40, 170);
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 28px Arial";
    ctx.fillText(`${parts.slice(0, cut).join(", ")},`, 40, 215);
    ctx.fillText(parts.slice(cut).join(", "), 40, 258);
  } else {
    photo(ctx, 40, 140, 200, 250, initialsOf(person));
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 30px Arial";
    ctx.fillText(f.name || fullNameOf(person), 280, 190);
    ctx.font = "26px Arial";
    ctx.fillText(`DOB: ${slash(f.dateOfBirth)}`, 280, 240);
    ctx.fillText((f.gender || "").toUpperCase(), 280, 285);
  }
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 48px Arial";
  ctx.textAlign = "center";
  ctx.fillText(f.number || "", W / 2, 520);
  ctx.textAlign = "left";
  return c.toDataURL("image/png");
}

function drawPan(f, person) {
  const k = canvas();
  if (!k) return "";
  const { c, ctx } = k;
  frame(ctx, "PAN CARD (sample)");
  ctx.fillStyle = "#334155";
  ctx.font = "22px Arial";
  ctx.fillText("Permanent Account Number", 40, 165);
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 42px Arial";
  ctx.fillText(f.number || "", 40, 215);
  ctx.font = "22px Arial";
  ctx.fillStyle = "#334155";
  [["Name", f.name], ["Father's Name", f.fatherName], ["Date of Birth", slash(f.dateOfBirth)]].forEach(([label, value], i) => {
    ctx.fillStyle = "#334155";
    ctx.font = "22px Arial";
    ctx.fillText(label, 40, 285 + i * 100);
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 30px Arial";
    ctx.fillText(value || "", 40, 322 + i * 100);
  });
  photo(ctx, 740, 150, 210, 260, initialsOf(person));
  return c.toDataURL("image/png");
}

// Card with a title, a photo and labelled rows (driving licence, voter ID)
function drawIdCard(title, numberLabel, number, list, person) {
  const k = canvas();
  if (!k) return "";
  const { c, ctx } = k;
  frame(ctx, title);
  ctx.fillStyle = "#334155";
  ctx.font = "22px Arial";
  ctx.fillText(numberLabel, 40, 165);
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 40px Arial";
  ctx.fillText(number || "", 40, 212);
  list.forEach(([label, value], i) => {
    ctx.fillStyle = "#334155";
    ctx.font = "22px Arial";
    ctx.fillText(`${label}: `, 40, 275 + i * 58);
    const w = ctx.measureText(`${label}: `).width;
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 26px Arial";
    ctx.fillText(value || "", 40 + w, 275 + i * 58);
  });
  photo(ctx, 740, 150, 210, 260, initialsOf(person));
  return c.toDataURL("image/png");
}

function drawBirthCertificate(f, person) {
  const k = canvas(W, 760);
  if (!k) return "";
  const { c, ctx } = k;
  frame(ctx, "BIRTH CERTIFICATE (sample)", W, 760);
  rows(ctx, 40, 160, [
    ["Registration No.", f.number],
    ["Name of child", f.name || fullNameOf(person)],
    ["Date of birth", slash(f.dateOfBirth)],
    ["Place of birth", f.placeOfBirth],
    ["Father's name", f.fatherName],
    ["Mother's name", f.motherName],
    ["Date of registration", slash(f.dateOfRegistration)],
  ], 72);
  return c.toDataURL("image/png");
}

function drawPhoto(person) {
  const k = canvas(350, 450);
  if (!k) return "";
  const { c, ctx } = k;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 350, 450);
  photo(ctx, 0, 0, 350, 450, initialsOf(person));
  return c.toDataURL("image/png");
}

// { frontImage, backImage } for a sample document
export function sampleImagesFor(doc, person = {}) {
  const f = doc.fields || {};
  switch (doc.type) {
    case "passport":
      return { frontImage: drawPassport(f, person), backImage: "" };
    case "aadhaar":
      return { frontImage: drawAadhaar(f, person, "front"), backImage: drawAadhaar(f, person, "back") };
    case "pan":
      return { frontImage: drawPan(f, person), backImage: "" };
    case "photo":
      return { frontImage: drawPhoto(person), backImage: "" };
    case "drivingLicence":
      return {
        frontImage: drawIdCard("DRIVING LICENCE (sample)", "DL No.", f.number, [
          ["Name", f.name || fullNameOf(person).toUpperCase()], ["DOB", slash(f.dateOfBirth)],
          ["Date of Issue", slash(f.dateOfIssue)], ["Valid Till", slash(f.dateOfExpiry)],
        ], person),
        backImage: "",
      };
    case "voterId":
      return {
        frontImage: drawIdCard("ELECTION COMMISSION · VOTER ID (sample)", "EPIC No.", f.number, [
          ["Elector's Name", f.name || fullNameOf(person)], ["Father's Name", f.relativeName],
          ["Sex", f.gender], ["Date of Birth", slash(f.dateOfBirth)],
        ], person),
        backImage: "",
      };
    case "birthCertificate":
      return { frontImage: drawBirthCertificate(f, person), backImage: "" };
    default:
      return { frontImage: "", backImage: "" };
  }
}

// Saves the passport, Aadhaar and PAN specimens for one person as PNG files (for testing auto-read)
export function downloadTestImages(person, documents) {
  documents
    .filter((d) => d.personId === person.id && ["passport", "aadhaar", "pan", "drivingLicence", "voterId", "birthCertificate"].includes(d.type))
    .forEach((d, i) => {
      const { frontImage } = sampleImagesFor(d, person);
      if (!frontImage) return;
      setTimeout(() => {
        const a = document.createElement("a");
        a.href = frontImage;
        a.download = `specimen-${d.type}-${(person.firstName || "person").toLowerCase()}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }, i * 400);
    });
}
