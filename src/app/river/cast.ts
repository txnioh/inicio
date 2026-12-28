import * as T from 'three';
import type { Person, Touch } from './people';
import touched from './touch.json';

/** The walks gone over by hand in Blender (scripts/river/retoque.sh). */
const touch = touched as { abrigo?: Touch };

/** Who is at the river, as in the photograph: the crews of the two rafts, those who wait on the landing and on the lane behind it,
 * and those among the tents. Metres; z grows towards the bridge. */
export function cast(raft: T.Object3D, second: T.Object3D, ground: (x: number, z: number) => number): Person[] {
  const loop = (points: number[][]) => new T.CatmullRomCurve3(points.map(([x, d]) => new T.Vector3(x, 0, -d)), true, 'centripetal');
  const on = (x: number, d: number, y?: number): [number, number, number] => [x, y ?? ground(x, -d), -d];
  const BLACK = '#17131a', BROWN = '#3a2620', CHESTNUT = '#5a3626', INK = '#1c2030';
  const crew = (boat: T.Object3D): Person[] => [
    { sex: 'w', pose: 'sit', wear: 'wJacket', hair: 'wLong', more: ['Vest'], at: [-.45, .24, -.44], turn: .05, seat: .41, aboard: boat, colors: { hair: BROWN, top: '#6d5b7e', inner: '#e8e0dc', legs: '#454560', shoes: '#9a3a32', trim: '#cfc6d6', extra: '#dd5638' } },
    { sex: 'm', pose: 'sit', wear: 'mJacket', hair: 'mPart', more: ['Vest'], at: [.42, .24, -.40], turn: -.12, seat: .41, aboard: boat, colors: { hair: BLACK, top: '#4a4468', inner: '#d8d5d0', legs: '#3a3b4c', shoes: '#a8382c', trim: '#8f8aa8', extra: '#d2452f' } },
    { sex: 'm', pose: 'pole', wear: 'mJacket', hair: 'mShort', more: ['Vest'], at: [-.88, .155, 2.85], turn: .1, aboard: boat, colors: { skin: '#e6b795', hair: BLACK, top: '#353d56', inner: '#b9bcc4', legs: '#2c3246', shoes: '#4a4038', trim: '#66708c', extra: '#c43c2c' } },
    { sex: 'w', pose: 'crouch', wear: 'wJacket', hair: 'wBob', more: ['Vest', 'Hat'], at: [.35, .24, -2.75], turn: -.35, aboard: boat, colors: { hair: CHESTNUT, top: '#e4dfd6', inner: '#f0ece6', legs: '#cfcac0', shoes: '#e4e0d8', trim: '#b9b3a8', extra: '#e2382f' } },
  ];
  // Up the lane by the water and down by the lawn; and a wider turn under the trees.
  const lane = loop([[11, 69], [9.9, 73], [9.7, 79], [10.4, 85], [10.2, 92], [10.6, 97.5], [12, 99], [13.2, 96.5], [12.6, 90], [12.4, 83], [12.2, 76], [12.2, 70.5]]);
  const short = loop([[14, 66.6], [13.9, 71], [14.3, 76.5], [15.4, 78.6], [16.9, 78], [17.9, 74.5], [18.6, 70.5], [18.4, 67], [16.3, 65.6]]);
  const lawn = loop([[20.2, 95.8], [22.6, 94.9], [26.5, 94.2], [29.2, 95.6], [28.8, 97.6], [26, 98.3], [22.4, 98.8]]);
  // Where walkers stop a while, to look at the water or about them.
  const laneRests: Person['rests'] = [[.16, 1.4, 8], [.46, 1.0, 6], [.80, 1.7, 9]];
  const shortRests: Person['rests'] = [[.30, 1.3, 7], [.74, -.6, 6]];
  const lawnRests: Person['rests'] = [[.42, 1.9, 7], [.86, .3, 6]];
  return [
    ...crew(raft), ...crew(second),
    // Walking.
    { sex: 'w', pose: 'walk', wear: 'wCoat', hair: 'wLong', touch: touch.abrigo, path: lane, start: .02, pace: 1.29, rests: laneRests, aside: -.36, colors: { hair: BROWN, top: '#b9824f', inner: '#efe7dc', legs: '#2e2a35', shoes: '#4b2f2a', trim: '#7d5232', extra: '#5b3b42' } },
    { sex: 'm', pose: 'walk', wear: 'mCoat', hair: 'mPart', gait: ['HandsInPockets', 'HandsInPockets', 0], path: lane, start: .02, pace: 1.29, rests: laneRests, aside: .36, colors: { hair: BLACK, top: '#39465f', inner: '#d9d4ca', legs: INK, shoes: '#2b2524', trim: '#202a3d' } },
    { sex: 'w', pose: 'walk', wear: 'wJacket', hair: 'wTail', more: ['Pack'], gait: ['Neutral', 'Proud', .40], path: lane, start: .36, pace: 1.40, rests: laneRests, colors: { hair: BLACK, top: '#e6b93a', inner: '#f3eee4', legs: '#39405a', shoes: '#e9e4da', trim: '#b98a24', extra: '#4a6a78' } },
    { sex: 'm', pose: 'walk', wear: 'mJacket', hair: 'mShort', more: ['Pack'], path: lane, start: .70, pace: 1.33, rests: laneRests, colors: { hair: BROWN, top: '#7f8fa0', inner: '#e4dfd6', legs: '#383e50', shoes: '#dcd7cd', trim: '#4f5d70', extra: '#3a3f4e' } },
    { sex: 'w', pose: 'walk', wear: 'wJacket', hair: 'wBob', path: short, start: .10, pace: 1.24, rests: shortRests, colors: { hair: CHESTNUT, top: '#b9d7dc', inner: '#f2eee8', legs: '#383e50', shoes: '#d8d2c8', trim: '#7aa6ae' } },
    { sex: 'm', pose: 'walk', wear: 'mJacket', hair: 'mPart', gait: ['Neutral', 'ArmsBySide', .3], path: short, start: .60, pace: 1.31, rests: shortRests, colors: { hair: BLACK, top: '#464a58', inner: '#c9c4ba', legs: '#8b8577', shoes: '#3b3432', trim: '#2f3340' } },
    { sex: 'w', pose: 'walk', wear: 'wCoat', hair: 'wBob', gait: ['Neutral', 'ArmsBySide', .35], path: lawn, start: .15, pace: 1.21, rests: lawnRests, colors: { hair: BLACK, top: '#d9d4c6', inner: '#b8475a', legs: '#2a2832', shoes: '#54382f', trim: '#a89f8c', extra: '#3a3f4a' } },
    { sex: 'm', pose: 'walk', wear: 'mCoat', hair: 'mShort', gait: ['HandsInPockets', 'HandsInPockets', 0], path: lawn, start: .62, pace: 1.29, rests: lawnRests, colors: { hair: CHESTNUT, top: '#8a2f3c', inner: '#e6e0d6', legs: INK, shoes: '#2b2524', trim: '#5d1f2a' } },
    // Waiting on the landing.
    { sex: 'w', pose: 'sit', wear: 'wJacket', hair: 'wLong', at: on(13.2, 60.7, .595), turn: 2.6, seat: .435, colors: { hair: BLACK, top: '#dcd7cf', inner: '#7d93a8', legs: '#3a3d4a', shoes: '#8c3b34', trim: '#aaa49a' } },
    { sex: 'm', pose: 'talk', wear: 'mCoat', hair: 'mShort', at: on(8.5, 71.4), turn: -1.35, colors: { hair: BLACK, top: '#35425a', inner: '#cfcac0', legs: '#2f3546', shoes: '#2a2628', trim: '#222c40' } },
    { sex: 'w', pose: 'talk', wear: 'wCoat', hair: 'wTail', at: on(9.6, 71.9), turn: 1.5, size: .98, colors: { hair: BROWN, top: '#3f5670', inner: '#f0e9df', legs: '#343a4c', shoes: '#3c2b2a', trim: '#2b3d52', extra: '#8a2f3c' } },
    { sex: 'w', pose: 'phone', wear: 'wJacket', hair: 'wBob', more: ['Phone'], at: on(7.9, 75.6), turn: 2.5, colors: { hair: BLACK, top: '#e6b93a', inner: '#f3eee4', legs: '#353a4a', shoes: '#e4dfd5', trim: '#b98a24' } },
    { sex: 'm', pose: 'stand', wear: 'mJacket', hair: 'mPart', more: ['Pack'], at: on(8.0, 80.2), turn: 1.9, colors: { hair: BROWN, top: '#4a4f64', inner: '#ded8ce', legs: '#333848', shoes: '#c9c3b8', trim: '#323648', extra: '#7a3b34' } },
    { sex: 'w', pose: 'hip', wear: 'wCoat', hair: 'wLong', at: on(16.6, 74.8), turn: 1.1, colors: { hair: CHESTNUT, top: '#7a8f86', inner: '#f0ece4', legs: '#2d2c38', shoes: '#4b332c', trim: '#566a62', extra: '#3a4256' } },
    { sex: 'm', pose: 'phone', wear: 'mCoat', hair: 'mPart', more: ['Phone'], at: on(21.6, 70.4), turn: 2.2, colors: { hair: BLACK, top: '#353b4a', inner: '#b8b4ac', legs: '#2c3140', shoes: '#26232a', trim: '#232836' } },
    // By the tents.
    { sex: 'm', pose: 'talk', wear: 'mJacket', hair: 'mShort', at: on(16.6, 96.4), turn: -1.5, colors: { hair: BLACK, top: '#3a4a3c', inner: '#cfcabd', legs: '#363c4c', shoes: '#3a3230', trim: '#27332a' } },
    { sex: 'w', pose: 'talk', wear: 'wJacket', hair: 'wTail', at: on(17.8, 96.7), turn: 1.5, colors: { hair: BROWN, top: '#a83a34', inner: '#f0e8dc', legs: '#363c4c', shoes: '#e2dccf', trim: '#77231f' } },
    { sex: 'm', pose: 'stand', wear: 'mCoat', hair: 'mPart', gait: ['HandsInPockets', 'HandsInPockets', 0], at: on(22.8, 105.2), turn: 3, colors: { hair: BLACK, top: '#4a5264', inner: '#d5d0c6', legs: '#383e50', shoes: '#28252b', trim: '#343b4a' } },
    { sex: 'w', pose: 'phone', wear: 'wCoat', hair: 'wBob', more: ['Phone'], at: on(27.6, 101.6), turn: 2, colors: { hair: BLACK, top: '#c9c4bb', inner: '#6d7f96', legs: '#2e3040', shoes: '#4b332c', trim: '#9a9488', extra: '#404658' } },
    { sex: 'w', pose: 'hip', wear: 'wJacket', hair: 'wLong', at: on(24.6, 87.8), turn: 2.9, colors: { hair: CHESTNUT, top: '#8496a2', inner: '#f2ede4', legs: '#404658', shoes: '#dcd6ca', trim: '#5c6d79' } },
    { sex: 'm', pose: 'talk', wear: 'mJacket', hair: 'mPart', more: ['Pack'], at: on(25.75, 88.2), turn: 1.7, colors: { hair: BLACK, top: '#d8d8d4', inner: '#434959', legs: '#404658', shoes: '#8a8276', trim: '#a5a59e', extra: '#3f5a52' } },
    // At the rafts of the left bank.
    { sex: 'm', pose: 'stand', wear: 'mJacket', hair: 'mShort', at: on(-23.6, 98, .6), turn: -1.2, colors: { skin: '#e6b795', hair: BLACK, top: '#454c5e', inner: '#b8b4ac', legs: '#363c4c', shoes: '#3a3230', trim: '#2f3442' } },
    { sex: 'm', pose: 'phone', wear: 'mJacket', hair: 'mPart', more: ['Phone'], at: on(-22.4, 95.4, .6), turn: 2.2, colors: { skin: '#e6b795', hair: BLACK, top: '#b5402e', inner: '#d6d0c4', legs: '#363c4c', shoes: '#3a3230', trim: '#7d2a1e' } },
  ];
}
