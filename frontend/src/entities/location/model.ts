export interface Region {
  id: string;
  code: string;
  nameUz: string;
  nameRu: string | null;
}

export interface District {
  id: string;
  regionId: string;
  code: string;
  nameUz: string;
  nameRu: string | null;
}
