export type Gender = 'male' | 'female'
export type Position = 'hitter' | 'setter' | 'any'

export interface Player {
  id: string
  name: string
  gender: Gender
  position: Position
}

export interface Settings {
  totalGames: number
  minFemales: number
  maxLineupSize: number
  avoidUnevenRotations: boolean
}

// Hard court size — always exactly 6 players on the court at one time
export const COURT_SIZE = 6

export interface SubRotation {
  serveChange: number
  comingOn: Player
  goingOff: Player
}

export interface GameLineup {
  game: number
  /** Full team assigned to this game (6–8 players). All rotate through court. */
  playing: Player[]
  /** Players not in this game at all. */
  bench: Player[]
  /** Serve-change rotation plan — only present when playing.length > COURT_SIZE */
  rotations?: SubRotation[]
  /** Warnings about players forced to sit extra consecutive serve changes */
  rotationWarnings?: string[]
}

export const DEFAULT_SETTINGS: Settings = {
  totalGames: 6,
  minFemales: 2,
  maxLineupSize: 6,
  avoidUnevenRotations: false,
}
