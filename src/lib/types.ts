export type WriteMode = "raceresult" | "overlay" | "sample";

export type Contest = {
  id: string;
  name: string;
};

export type RankingRow = {
  bib: string;
  participantId: string;
  place: number | null;
  placeLabel: string;
  name: string;
  number: string;
  bike: string;
  city: string;
  club: string;
  laps: string;
  time: string;
  gap: string;
  bestLap: string;
  points: number | null;
  pointsSource: "raceresult" | "overlay" | "scale" | "none";
  isNew: boolean;
  blockedByNewRule: boolean;
  photoData: string | null;
  brandId: string | null;
  logoData: string | null;
};

export type GraphicLayout = "podium" | "standings" | "both";
export type GraphicAspect = "story" | "post" | "wide";

export type GraphicSettings = {
  title: string;
  roundName: string;
  accent: string;
  background: string;
  ink: string;
  layout: GraphicLayout;
  aspect: GraphicAspect;
};

export type ChampionshipRule = {
  roundCount: number | null;
  roundNumber: number | null;
  lastScoringRound: number | null;
  newRidersBlocked: boolean;
  inferredRound: boolean;
};

export type EventSnapshot = {
  eventId: string;
  eventName: string;
  eventUrl: string;
  server: string;
  contests: Contest[];
  listName: string;
  eventOver: boolean;
  lastSync: string;
  rankingLive: boolean;
  sample: boolean;
  writeMode: WriteMode;
  pointsField: string | null;
  apiConfigured: boolean;
  error: string | null;
};

export type RankingResponse = EventSnapshot & {
  contestId: string;
  rows: RankingRow[];
  overlayCount: number;
  championship: ChampionshipRule;
  graphics: GraphicSettings;
  blockId?: string | null;
};

export type SaveResult = {
  ok: boolean;
  writeMode: WriteMode;
  pointsField: string | null;
  saved: number;
  message: string;
  error: string | null;
  lastSync: string;
};

export type StandingEventColumn = {
  eventId: string;
  label: string;
  roundNumber: number | null;
};

export type StandingRider = {
  place: number;
  riderKey: string;
  name: string;
  total: number;
  byEvent: Record<string, number | null>;
};

export type ContestStandings = {
  contestKey: string;
  contestName: string;
  riders: StandingRider[];
};

export type BlockStandings = {
  blockId: string;
  modality: string;
  title: string;
  events: StandingEventColumn[];
  contests: ContestStandings[];
};
