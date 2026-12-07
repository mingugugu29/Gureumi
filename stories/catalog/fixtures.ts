import { fn } from 'storybook/test';
import { mockTripStartingOn, MOCK_MEMBERS } from '../../modules/trip/mock';
import { DEFAULT_GURUMI } from '../../modules/companion/gurumiStyle';
import { routeLegs } from '../../modules/trip/route';
import type { Course, DayWeather, TripInvite, TripMember } from '../../types';
import type { TripCommentsState } from '../../modules/party/useTripComments';

export const trip = mockTripStartingOn('2026-12-12');
export const day = trip.days[0];
export const stop = day.stops[0];
export const me = MOCK_MEMBERS[0].actor;
export const members: TripMember[] = MOCK_MEMBERS.map((member, i) => ({ id: `catalog-member-${i}`, tripId: trip.id, displayName: member.displayName, actor: member.actor, role: i === 0 ? 'owner' : 'editor', joinedAt: '2026-12-01T00:00:00Z', gurumi: 'jelly:grape' }));
export const gurumi = DEFAULT_GURUMI;
export const legs = routeLegs(day.stops, trip.base, 'walk');
export const weather: DayWeather = { date: day.date!, available: true, condition: 'rain', tempMin: 5, tempMax: 12, pop: 80 };
export const course: Course = { id: 'catalog-course', anchor: trip.base, radiusM: 2000, moodIds: ['quiet'], slots: day.stops.slice(0, 3).map((stop, index) => ({ slotOrder: index as 0 | 1 | 2, category: stop.place.category, place: stop.place, moodScore: 0.8, swapCount: 0 })), totalDistM: 1200, shareSlug: 'storybook-example', createdAt: '2026-12-01T00:00:00Z', savedAt: null };
export const invite: TripInvite = { id: 'catalog-invite', tripId: trip.id, role: 'editor', label: '친구 초대 예시', createdAt: '2026-12-01T00:00:00Z', expiresAt: '2099-12-31T00:00:00Z', revokedAt: null, token: null };
export const comments = [{ id: 'catalog-comment', body: '한옥마을부터 같이 둘러볼까요?', createdAt: '2026-12-07T00:00:00Z', authorName: '여행 친구', authorGurumi: 'jelly:grape', authorMemberId: members[1].id, mine: false, canDelete: true }];
export const commentState: TripCommentsState = { comments, canWrite: true, loaded: true, problem: null, draft: '', setDraft: fn(), sending: false, deletingId: null, now: Date.parse('2026-12-07T00:05:00Z'), send: fn(async () => {}), remove: fn(async () => {}), reload: fn(async () => {}) };
