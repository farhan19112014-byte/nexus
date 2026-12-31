/** the film of going into the hidden archive */
import type { Reel } from '../../book/film/Film';
import { LAW_NAME, type LawPlace } from '../brief';
import { RISE, STAMP } from './pages';
import { makeStage } from './director';
import { cutAt, cutsOf, lengthOf, SAYS, type Film } from './script';
export const lawReel = (film: Film, place: LawPlace, picture: string): Reel => ({ id: 'law', small: 'Into the law', title: LAW_NAME[place].replace(/^./, (x) => x.toUpperCase()), cuts: cutsOf(film), length: lengthOf(film), at: (t) => cutAt(film, t), says: SAYS, pages: film === 'full' ? [RISE, STAMP] : [], pictures: [picture], make: ({ pictures, ...set }) => makeStage({ ...set, place, picture: pictures[0] }) as ReturnType<Reel['make']> });
