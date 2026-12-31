/** the film of going into his mind */
import type { Reel } from '../../book/film/Film';
import { MIND_NAME, type MindPlace } from '../thought';
import { ALARM, QUIET } from './pages';
import { makeStage } from './director';
import { cutAt, cutsOf, lengthOf, SAYS, type Film } from './script';
export const mindReel = (film: Film, place: MindPlace, picture: string): Reel => ({ id: 'mind', small: 'Into his mind', title: MIND_NAME[place].replace(/^./, (x) => x.toUpperCase()), cuts: cutsOf(film), length: lengthOf(film), at: (t) => cutAt(film, t), says: SAYS, pages: film === 'full' ? [ALARM, QUIET] : [], pictures: [picture], make: ({ pictures, ...set }) => makeStage({ ...set, place, picture: pictures[0] }) as ReturnType<Reel['make']> });
