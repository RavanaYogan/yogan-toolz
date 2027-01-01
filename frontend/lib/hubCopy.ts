import { HOSTED, MAX_UPLOAD_MB, RETENTION_MINUTES } from "./site";
import type { Domain } from "./tools";

export type Question = { question: string; answer: string };

const PRIVACY: Question = {
  question: "What happens to my files?",
  answer: HOSTED
    ? `Each file is tied to your account, so nobody else can open it. It is deleted after ${RETENTION_MINUTES} minutes, together with the result.`
    : "They stay on this computer. Nothing is uploaded to anyone else.",
};

/** What each hub page says under its tools: what the set is for, and the questions people type into a search box. */
export const HUB_COPY: Record<Domain, { heading: string; lead: string; questions: Question[] }> = {
  pdf: {
    heading: "Everything a PDF needs before you send it",
    lead: "Put pages in order, make the file smaller, sign it, black out what is private, then lock it. Each job is its own page with only the settings it needs.",
    questions: [
      {
        question: "How do I make a PDF smaller?",
        answer:
          "Open Compress PDF and pick a level. Low keeps images as they are, balanced brings them down to 150 DPI, and maximum goes to 96 DPI for the smallest file.",
      },
      {
        question: "Can I edit a PDF without paying?",
        answer:
          "Yes. Rotate, crop, number, watermark, reorder and delete pages, fill in forms and add your signature. Nothing is held back for a paid plan and no watermark is added.",
      },
      {
        question: "Which files can I turn into a PDF?",
        answer: "JPG and other images, plain text, CSV tables, HTML pages, EPUB books, and a ZIP full of images and PDFs.",
      },
      PRIVACY,
    ],
  },
  image: {
    heading: "From a phone photo to a picture you can use",
    lead: "Cut out the background, crop, resize, compress or convert. The tools read the HEIC photos an iPhone takes as well as the usual web formats.",
    questions: [
      {
        question: "Which image formats work?",
        answer: `JPG, PNG, WEBP, TIFF, BMP and HEIC, up to ${MAX_UPLOAD_MB} MB each.`,
      },
      {
        question: "How do I remove the background from a photo?",
        answer:
          "Open Remove background and add the photo. Automatic finds the subject by itself and suits busy backgrounds. By colour removes one flat backdrop and is cleaner for studio shots.",
      },
      {
        question: "How do I resize without stretching?",
        answer: "In Resize image, choose to fit the picture inside a box. That keeps its shape. Forcing both width and height will stretch it.",
      },
      PRIVACY,
    ],
  },
  video: {
    heading: "Short jobs that should not need an editor",
    lead: "Trim the ends, turn a sideways clip, join two takes, make the file small enough to send, or pull out a GIF. Every tool does one thing and shows you the result.",
    questions: [
      {
        question: "How do I make a video file smaller?",
        answer:
          "Open Compress video. A higher setting compresses harder, and the picture starts to soften above 32. Making the frame narrower shrinks the file further.",
      },
      {
        question: "Which format should I convert to?",
        answer:
          "MP4 plays nearly everywhere. WEBM is smaller and made for websites. MOV suits QuickTime, and AVI is there for older software.",
      },
      {
        question: "How long can a GIF be?",
        answer: "Up to 60 seconds. Above 24 frames a second a GIF gets big quickly, so start lower and raise it only if the motion looks rough.",
      },
      PRIVACY,
    ],
  },
  audio: {
    heading: "Cut, join and level any recording",
    lead: "Keep the chorus, split a long recording into parts, raise a quiet voice note or slow a lecture down. You can also set sound to pictures or swap the soundtrack of a video.",
    questions: [
      {
        question: "How do I cut a song?",
        answer: "Open Cut audio, add the file, choose where the part starts and how long it lasts, then save it as MP3, WAV, M4A or AAC.",
      },
      {
        question: "Does changing the speed change the pitch?",
        answer: "No. Audio speed goes from 0.25x to 4x and keeps voices at their normal pitch.",
      },
      {
        question: "How many files can I join?",
        answer: "Up to 20 in one go. Put them in the order you want before you merge.",
      },
      PRIVACY,
    ],
  },
  files: {
    heading: "Many files in, one file out",
    lead: "Zip a folder with everything inside it, pack loose files together, or turn text, tables and archives into a PDF anyone can open.",
    questions: [
      {
        question: "Can I zip a whole folder?",
        answer: "Yes. Folder to ZIP takes the folder with all its subfolders, with no size limit.",
      },
      {
        question: "Which file types can go in a ZIP?",
        answer: "Any. Files to ZIP does not look at the type, so you can mix documents, photos and videos.",
      },
      {
        question: "What does ZIP to PDF do?",
        answer: "It takes every image and PDF inside the ZIP and joins them into one PDF, in the order of their file names.",
      },
      PRIVACY,
    ],
  },
  social: {
    heading: "Keep the post as a normal file",
    lead: "Paste the link and check the preview before you save. Only public posts work, and only save what you own or have permission to keep.",
    questions: [
      {
        question: "Which links work?",
        answer: "Public Instagram Reels and posts, Pinterest pins and Threads posts. Private accounts do not work.",
      },
      {
        question: "What do I get from a post with several photos?",
        answer: "You can save one photo or video at a time, or take the whole carousel as a ZIP.",
      },
      {
        question: "Do Reels keep their sound?",
        answer: "Yes. A Reel is saved as an MP4 with its sound, at full quality.",
      },
    ],
  },
};
