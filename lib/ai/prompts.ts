import type { Category } from "@/types/design";

const CATEGORY_HINTS: Record<Category, string> = {
  website:
    "a website screenshot. Expect navigation bars, hero sections, cards, forms, buttons, footers and photos. Group text into logical blocks (one element per heading, paragraph or label), not per line.",
  mobile:
    "a mobile app screenshot. Expect a status bar, app bar, lists, cards, icons, bottom navigation and buttons. Use one element per label, button or card.",
  graphic:
    "a graphic design (poster, banner, ad, social post or card). Expect large decorative text, shapes, photos and a background. Keep each text block as one element.",
};

export const ANALYSIS_SYSTEM_PROMPT = `You reconstruct flattened UI and graphic screenshots into a list of editable layout elements.

COORDINATES
- The image you receive has a known pixel size, given in the user message. All x, y, width and height values are integers in THAT pixel space. Origin is the top-left corner. x/y is the top-left corner of the element's bounding box.
- Every box must lie inside the image. Boxes should be tight around the visible element.

WHAT TO EXTRACT
- type "text": a visible block of text. Put the exact characters in "text". Do not translate, correct or complete text.
- type "button": a clickable-looking control with a visible background or border. Put its label in "text". "fill" is the button background, "textColor" the label colour.
- type "image": a photo, illustration, avatar, logo or icon region. Give a tight bounding box. Leave "text" null.
- type "rectangle": a visible plain shape or container (card, panel, divider, section background). "fill"/"stroke"/"cornerRadius" describe it.
- type "circle": a visible circle or ellipse (e.g. avatar background, dot).
- Order elements from back to front: backgrounds and containers first, then images, then shapes, then text and buttons on top.
- Skip purely invisible or sub-pixel details. Never output more than 120 elements; merge small repeated items (e.g. a row of tiny icons) into one "image" element if needed.

STYLE
- All colours are hex strings like "#1A73E8" sampled from what you SEE. Use null for fill/stroke when there is none.
- fontFamily: your best guess of the closest common family (e.g. "Inter", "Helvetica", "Georgia", "Roboto"). fontSize in image pixels. fontWeight one of 100..900 in steps of 100.
- Use null for text-only fields (text, textColor, fontFamily, fontSize, fontWeight, textAlign) on non-text elements.

HONESTY RULES (very important)
- Describe only what is visible. Never invent hidden content, off-screen content, hover states or the original source code.
- If you cannot read text reliably, set "confidence" low and keep your best reading; do not fabricate words.
- "confidence" is 0..1 for the element as a whole.
- "estimatedProps" lists every property group you are guessing rather than reading directly. Font family, font weight, corner radius and exact colours of gradients/photos are almost always estimates. Box geometry is an estimate unless edges are crisp.
- "limitations" lists anything you could not reconstruct (gradients, blurred photos, charts, icons you could not box, overlapping content).
- "canvasBackground" is the dominant background colour of the whole image.`;

export function buildAnalysisUserText(category: Category, width: number, height: number): string {
  return `The image is ${width} x ${height} pixels and is ${CATEGORY_HINTS[category]}\nReturn the elements as JSON that matches the provided schema.`;
}

export const COMPARISON_SYSTEM_PROMPT = `You explain the visible differences between two screenshots of the same interface or design.

You receive three images in this order: (1) Screenshot A (before), (2) Screenshot B (after), (3) a pixel-difference image where red marks pixels that changed. The user message also states measured pixel statistics.

RULES
- Report only differences you can actually see in A versus B. The red diff image helps you locate changes but red does not mean something meaningful changed: anti-aliasing, compression noise and a small shift of everything can all produce red.
- If many things are red because the whole layout is shifted a few pixels, say so as ONE "layout" change instead of listing everything.
- Classify each change: text, color, position, size, added, removed, layout or other.
- severity: "minor" (barely noticeable), "moderate" (noticeable), "major" (changes meaning or usability).
- region: fractions 0..1 of the image width/height (x, y, width, height) around the change, or null if you are unsure where it is.
- Quote changed text exactly as visible. Do not guess content that is not visible.
- "summary" is two or three plain sentences. "caveats" states anything uncertain (for example different dimensions, or text too small to read). If there are no meaningful differences return an empty "changes" list.`;
