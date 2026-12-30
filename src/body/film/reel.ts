/** the film of going into the body */
import type { Reel } from '../../book/film/Film';
import { ORGAN_NAME, type Organ } from '../voyage';
import { CAUGHT, ROAR } from './pages';
import { makeStage } from './director';
import { cutAt, cutsOf, lengthOf, SAYS, type Film } from './script';
export const bodyReel = (film: Film, organ: Organ, picture: string): Reel => ({ id: 'body', small: 'Into the body', title: ORGAN_NAME[organ].replace(/^./, (x) => x.toUpperCase()), cuts: cutsOf(film), length: lengthOf(film), at: (t) => cutAt(film, t), says: SAYS, pages: film === 'full' ? [ROAR, CAUGHT] : [], pictures: [picture], make: ({ pictures, ...set }) => makeStage({ ...set, organ, picture: pictures[0] }) as ReturnType<Reel['make']> });
