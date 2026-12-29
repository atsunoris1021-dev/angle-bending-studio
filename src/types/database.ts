export type ShapeType = "ro" | "ko" | "l";
export type SeamSide = "left" | "top" | "right" | "bottom";
export type Thickness = 3 | 4 | 5 | 6 | 8 | 9;

export interface FolderRow {
  id: string;
  parent_id: string | null;
  name: string;
  color: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface DrawingRow {
  id: string;
  folder_id: string;
  name: string;
  shape: ShapeType;
  thickness: Thickness;
  angle_size: string;
  dim_a: number;
  dim_b: number;
  dim_c: number;
  dim_d: number;
  seam_side: SeamSide;
  quantity: number;
  memo: string;
  created_at: string;
  updated_at: string;
}

export interface DrawingDraft {
  id: string | null;
  folder_id: string;
  name: string;
  shape: ShapeType;
  thickness: Thickness;
  angle_size: string;
  dim_a: number;
  dim_b: number;
  dim_c: number;
  dim_d: number;
  seam_side: SeamSide;
  quantity: number;
  memo: string;
}

export type Database = {
  public: {
    Tables: {
      folders: {
        Row: FolderRow;
        Insert: {
          id?: string;
          parent_id?: string | null;
          name: string;
          color?: string;
          sort_order?: number;
        };
        Update: {
          parent_id?: string | null;
          name?: string;
          color?: string;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "folders_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "folders";
            referencedColumns: ["id"];
          },
        ];
      };
      drawings: {
        Row: DrawingRow;
        Insert: {
          id?: string;
          folder_id: string;
          name: string;
          shape: ShapeType;
          thickness: Thickness;
          angle_size?: string;
          dim_a: number;
          dim_b: number;
          dim_c?: number;
          dim_d?: number;
          seam_side?: SeamSide;
          quantity?: number;
          memo?: string;
        };
        Update: {
          folder_id?: string;
          name?: string;
          shape?: ShapeType;
          thickness?: Thickness;
          angle_size?: string;
          dim_a?: number;
          dim_b?: number;
          dim_c?: number;
          dim_d?: number;
          seam_side?: SeamSide;
          quantity?: number;
          memo?: string;
        };
        Relationships: [
          {
            foreignKeyName: "drawings_folder_id_fkey";
            columns: ["folder_id"];
            isOneToOne: false;
            referencedRelation: "folders";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
