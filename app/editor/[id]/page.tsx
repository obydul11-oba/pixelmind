import EditorLoader from "@/components/editor/EditorLoader";

export default async function EditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; // Next.js 16: params is async
  return <EditorLoader id={id} />;
}
