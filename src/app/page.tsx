import { AngleStudioApp } from "@/components/AngleStudioApp";
import { createSupabaseClient, getSupabaseConfig } from "@/lib/supabase";
import type { DrawingRow, FolderRow } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { url, key } = getSupabaseConfig();

  if (!url || !key) {
    return (
      <AngleStudioApp
        initialFolders={[]}
        initialDrawings={[]}
        initialError="Supabase の環境変数が未設定です (.env.local / Vercel Env を確認してください)"
      />
    );
  }

  try {
    const supabase = createSupabaseClient();
    const [foldersRes, drawingsRes] = await Promise.all([
      supabase
        .from("folders")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase
        .from("drawings")
        .select("*")
        .order("updated_at", { ascending: false }),
    ]);

    if (foldersRes.error) throw foldersRes.error;
    if (drawingsRes.error) throw drawingsRes.error;

    return (
      <AngleStudioApp
        initialFolders={(foldersRes.data ?? []) as FolderRow[]}
        initialDrawings={(drawingsRes.data ?? []) as DrawingRow[]}
      />
    );
  } catch (err) {
    return (
      <AngleStudioApp
        initialFolders={[]}
        initialDrawings={[]}
        initialError={
          err instanceof Error ? err.message : "データベース読み込みに失敗しました"
        }
      />
    );
  }
}
