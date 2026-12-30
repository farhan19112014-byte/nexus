/** the film of going into the computer */
import type { Reel } from '../../book/film/Film';
import { CHIP_NAME, type ChipPlace } from '../signal';
import { PATCH, SCREECH } from './pages';
import { makeStage } from './director';
import { cutAt, cutsOf, lengthOf, SAYS, type Film } from './script';
export const chipReel = (film: Film, place: ChipPlace, picture: string): Reel => ({ id: 'chip', small: 'Into the computer', title: CHIP_NAME[place].replace(/^./, (x) => x.toUpperCase()), cuts: cutsOf(film), length: lengthOf(film), at: (t) => cutAt(film, t), says: SAYS, pages: film === 'full' ? [SCREECH, PATCH] : [], pictures: [picture], make: ({ pictures, ...set }) => makeStage({ ...set, place, picture: pictures[0] }) as ReturnType<Reel['make']> });
