/** the film of going into the textbook */
import { sheetsOf } from '../worlds';
import type { World } from '../trip';
import type { Reel } from './Film';
import { DRAW, RUB } from './pages';
import { makeStage } from './director';
import { cutAt, cutsOf, lengthOf, SAYS, type Film } from './script';
export const bookReel = (film: Film, world: World, title: string): Reel => ({ id: 'book', small: 'Into the textbook', title, cuts: cutsOf(film), length: lengthOf(film), at: (t) => cutAt(film, t), says: SAYS, pages: film === 'full' ? [RUB, DRAW] : [], pictures: sheetsOf(world), white: ['pull', 'fall'], make: ({ pictures, ...set }) => makeStage({ ...set, world, title, sheets: pictures }) as ReturnType<Reel['make']> });
