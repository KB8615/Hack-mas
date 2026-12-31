export interface Note { id: string; text: string }
export interface Person {
  id: string; name: string; relationship: string; email: string | null;
  birthMonth: number; birthDay: number; birthYear: number | null; notes: Note[];
  next: { date: string; weekday: string; inDays: number; when: string; turning: number | null };
}
export interface Upcoming { date: string; timeZone: string; today: Person[]; week: Person[]; month: Person[]; year: Person[] }
export interface Reminder { id: string; kind: 'month' | 'week' | 'person'; personId: string | null; title: string; body: string; date: string; read: boolean }
export interface Me { role: 'owner' | 'judge'; timeZone: string; today: string }
export interface Design {
  palette: 'dusk' | 'firelight' | 'garden' | 'berry' | 'lemon' | 'seaside';
  lettering: 'storybook' | 'handwritten' | 'brush' | 'poster';
  centrepiece: 'cake' | 'cupcake' | 'none';
  flavour: 'blueberry' | 'strawberry' | 'chocolate' | 'lemon';
  candles: number;
  flowers: 'none' | 'daisies' | 'poppies' | 'tulips' | 'marigolds' | 'lavender' | 'mixed';
  wick: boolean; bunting: boolean;
  headline: string; toName: string; message: string; fromName: string;
}
export interface Card { id: string; personId: string | null; design: Design; updatedAt: string }
export interface Letter {
  id: string; personId: string | null; personName: string | null; recipientEmail: string | null; subject: string; message: string;
  cardId: string | null; status: 'draft' | 'approved' | 'sending' | 'sent' | 'failed'; draftedBy: 'person' | 'agent'; contentHash: string;
  approvedAt: string | null; sentAt: string | null; problem: string | null; mayHaveBeenSent: boolean; updatedAt: string;
}
export interface Choice { label: string; say: string; option?: { field: string; value: string | number | boolean } }
export interface ChatMessage { author: 'person' | 'wick'; text: string; choices?: Choice[]; at: string }
/** What the post van can really do here: "real" sends, "practice" only pretends, "off" refuses. */
export type PostMode = 'real' | 'practice' | 'off';
/** What is really on Wick's shelf in Box. `practice` means a pretend shelf that forgets. */
export interface Shelf { lists: string[]; cards: { person: string; files: string[] }[]; practice: boolean }
export interface KeptCard { name: string; alreadyKept: boolean; practice: boolean }
export interface KeptList { name: string; practice: boolean }
