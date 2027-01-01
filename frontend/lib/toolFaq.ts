import type { Question } from "./hubCopy";

/**
 * One or two questions that belong to a single tool, so its page says something the others do not.
 * Keep them true to the options on the tool's own page.
 */
export const TOOL_FAQ: Record<string, Question[]> = {
  "compress-pdf": [
    {
      question: "Which compression level should I choose?",
      answer:
        "Start with balanced. It brings images down to 150 DPI, which still looks good on screen and on paper. Low is lossless and saves less. Maximum goes to 96 DPI for the smallest file, with visibly softer images.",
    },
  ],
  "merge-pdf": [
    {
      question: "Can I change the order before merging?",
      answer: "Yes. Every PDF you add shows up in a list. Put the list in the order you want, and the pages follow it.",
    },
  ],
  "split-pdf": [
    {
      question: "What are the ways to split a PDF?",
      answer:
        "Three. Pull a page range into one PDF, save every page as its own file, or cut the document into parts of a fixed number of pages. When there is more than one file you get a ZIP.",
    },
  ],
  "pdf-to-jpg": [
    {
      question: "Should I pick JPG, PNG or WEBP?",
      answer:
        "JPG gives the smallest files and suits photos and scans. PNG is lossless and keeps text and line art sharper. WEBP is smaller than JPG at a similar quality.",
    },
  ],
  "ocr-pdf": [
    {
      question: "Does OCR change how the pages look?",
      answer:
        "No. The scan stays as it is and the text is added so you can search and copy it. Pages that already have text can be skipped.",
    },
  ],
  "sign-pdf": [
    {
      question: "How can I add my signature?",
      answer:
        "Draw it with a mouse, finger or pen, type your name in a handwriting style, or upload a picture of it. A transparent PNG looks best. Then place it anywhere on the page.",
    },
  ],
  "redact-pdf": [
    {
      question: "Can someone recover the text under the black bars?",
      answer: "No. The words themselves are removed from the file, not just covered, so there is nothing left to copy.",
    },
    {
      question: "Does it work on a scanned PDF?",
      answer: "Yes, by drawing boxes. A scan has no words to search for, so the word list finds nothing in it.",
    },
  ],
  "share-pdf": [
    {
      question: "How long does the link work?",
      answer: "24 hours, for anyone who has it. You can switch it off earlier. After that the PDF is deleted. One PDF can be up to 25 MB.",
    },
  ],
  "unlock-pdf": [
    {
      question: "Can it open a PDF when I do not know the password?",
      answer: "No. It removes the password from a PDF you can already open, so you need to enter it once.",
    },
  ],
  "remove-background": [
    {
      question: "Automatic or by colour: which is better?",
      answer:
        "Automatic finds the subject itself and is best for a photo with a busy background. By colour removes one backdrop colour and is cleaner for a flat studio background.",
    },
  ],
  "compress-image": [
    {
      question: "What quality setting should I use?",
      answer: "75 is a good default. Lower makes a smaller file, with marks that become easier to see.",
    },
  ],
  "resize-image": [
    {
      question: "How do I keep the picture from stretching?",
      answer: "Choose to fit it inside a box. The shape is kept and the tighter side sets the size. Setting an exact width and height can stretch it.",
    },
  ],
  "upscale-image": [
    {
      question: "How much larger can I make a picture?",
      answer: "Between 2x and 4x. Edge sharpening brings back some of the crispness that enlarging softens. Leave it on for photos.",
    },
  ],
  "trim-video": [
    {
      question: "How exact is the cut?",
      answer:
        "To the frame. Drag the handles on the filmstrip, then use the arrow keys to move one frame at a time, or Shift and an arrow for one second.",
    },
  ],
  "compress-video": [
    {
      question: "How do I get the smallest video without ruining it?",
      answer: "Raise the compression step by step. The picture softens above 32. If you need a smaller file, reduce the width as well.",
    },
  ],
  "convert-video": [
    {
      question: "Which video format should I choose?",
      answer:
        "MP4 plays everywhere. WEBM is smaller and made for the web. MOV and MKV hold the same H.264 picture in another container, and AVI is for older software.",
    },
  ],
  "video-to-gif": [
    {
      question: "How long can the GIF be?",
      answer: "Up to 60 seconds. Above 24 frames a second the file grows fast, and fewer colours make it smaller again.",
    },
  ],
  "extract-audio": [
    {
      question: "MP3, WAV, AAC or M4A?",
      answer: "MP3 is small and plays anywhere. WAV is uncompressed, for more editing. AAC sounds better than MP3 at the same size, and M4A is AAC in an MP4 audio file.",
    },
  ],
  "merge-audio": [
    { question: "How many files can I join?", answer: "From 2 to 20. They are joined in the order of the list, which you can change." },
  ],
  "audio-speed": [
    { question: "Will voices sound higher when I speed up?", answer: "No. The pitch stays the same from 0.25x to 4x." },
  ],
};
