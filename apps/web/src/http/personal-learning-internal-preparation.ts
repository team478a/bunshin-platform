import 'server-only';
import { ApplicationError, toApiError } from '@bunshin/shared';
import { requestIdFromHeader } from '@bunshin/observability';
import { z } from 'zod';
import { currentUserProvider } from '../auth/current-user';
import { resolveManagedServiceContext } from '../services/public-service';
import {
  isolatedPilotPreparationAllowed,
  programPreparationTarget,
} from '../services/personal-learning-program-preparation';
import {
  personalLearningPreparationAccess,
  recheckPersonalLearningPreparationAccess,
} from '../services/personal-learning-preparation-access';

const headers = { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' };
/** Read-only own-target projection. Mutations stay in the existing trusted operations. */
export async function personalLearningInternalPreparationResponse(request: Request, slug: string) {
  const requestId = requestIdFromHeader(request.headers.get('x-request-id'));
  try {
    if (request.method !== 'GET')
      return Response.json({ requestId }, { status: 405, headers: { ...headers, allow: 'GET' } });
    const query = new URL(request.url).searchParams;
    const selected = query.get('groupMembershipId');
    if (
      [...query.keys()].some((key) => key !== 'groupMembershipId') ||
      query.getAll('groupMembershipId').length > 1 ||
      (selected !== null && !z.uuid().safeParse(selected).success)
    )
      throw new ApplicationError('VALIDATION_ERROR', 'query not accepted');
    const actor = await (await currentUserProvider()).getCurrentUser();
    if (!actor) throw new ApplicationError('UNAUTHENTICATED', 'session required');
    const service = await resolveManagedServiceContext(slug, actor.userId);
    const authority = personalLearningPreparationAccess(
      'PERSONAL_LEARNING_PARTICIPANT_PREPARATION',
    );
    if (!authority || programPreparationTarget(service) !== authority.serviceProgramId)
      throw new ApplicationError('NOT_FOUND', 'preparation unavailable');
    const allowSelection = isolatedPilotPreparationAllowed(authority.serviceProgramId);
    if (selected && !allowSelection)
      throw new ApplicationError('VALIDATION_ERROR', 'query not accepted');
    const db = await import('@bunshin/database');
    const operation = await new db.PrismaPersonalLearningPilotOperations(
      db.prisma,
      authority,
      () => {
        recheckPersonalLearningPreparationAccess(
          'PERSONAL_LEARNING_PARTICIPANT_PREPARATION',
          authority,
        );
        if (programPreparationTarget(service) !== authority.serviceProgramId)
          throw new ApplicationError('NOT_FOUND', 'preparation changed');
      },
    ).read(actor.userId);
    const participants = await new db.PrismaPersonalLearningParticipantAdminRepository(
      db.prisma,
      authority,
    ).read(actor.userId);
    const owner = await db.prisma.groupMembership.findFirst({
      where: {
        workspaceId: authority.workspaceId,
        groupId: authority.groupId,
        userId: actor.userId,
        status: 'ACTIVE',
        serviceRole: 'SERVICE_OWNER',
      },
      select: { id: true },
    });
    if (!owner) throw new ApplicationError('NOT_FOUND', 'owner preparation unavailable');
    const selectable = allowSelection
      ? await db.prisma.groupMembership.findMany({
          where: {
            workspaceId: authority.workspaceId,
            groupId: authority.groupId,
            status: 'ACTIVE',
            serviceRole: 'PARTICIPANT',
            user: { status: 'ACTIVE' },
          },
          select: { id: true, user: { select: { displayName: true } } },
          orderBy: { id: 'asc' },
        })
      : [];
    if (selected && !selectable.some(({ id }) => id === selected))
      throw new ApplicationError('NOT_FOUND', 'participant preparation unavailable');
    const membershipId = selected ?? owner.id;
    const enrollment = await db.prisma.programEnrollment.findFirst({
      where: { ...authority, groupMembershipId: membershipId },
      select: { id: true, status: true, supportMode: true, startsAt: true, endsAt: true },
    });
    const now = new Date();
    const offerings = await db.prisma.programOffering.findMany({
      where: { ...authority, status: 'ACTIVE', isFree: true, priceReference: null },
      select: { id: true, termsSnapshot: true, startsAt: true, endsAt: true },
    });
    const eligible = offerings.filter((o) => {
      const terms = o.termsSnapshot as { participation?: string; supportModes?: unknown } | null;
      return (
        terms?.participation === 'INVITATION_ONLY' &&
        Array.isArray(terms.supportModes) &&
        terms.supportModes.includes('GUIDED') &&
        (!o.startsAt || o.startsAt <= now) &&
        (!o.endsAt || o.endsAt > now)
      );
    });
    const seat = enrollment
      ? participants.seats.find((s) => s.programEnrollmentId === enrollment.id)
      : undefined;
    recheckPersonalLearningPreparationAccess(
      'PERSONAL_LEARNING_PARTICIPANT_PREPARATION',
      authority,
    );
    if (programPreparationTarget(service) !== authority.serviceProgramId)
      throw new ApplicationError('NOT_FOUND', 'preparation changed');
    return Response.json(
      {
        data: {
          operation,
          policy: participants.policy,
          groupMembershipId: membershipId,
          ...(allowSelection
            ? { selectable: selectable.map(({ id, user }) => ({ id, name: user.displayName })) }
            : {}),
          programOfferingId: eligible.length === 1 ? eligible[0]!.id : null,
          programEnrollmentId: enrollment?.id ?? null,
          enrollmentReady:
            !!enrollment &&
            enrollment.status === 'ACTIVE' &&
            enrollment.supportMode === 'GUIDED' &&
            (!enrollment.startsAt || enrollment.startsAt <= now) &&
            enrollment.endsAt === null,
          seatStatus: !seat
            ? 'ABSENT'
            : seat.revokedAt
              ? 'REVOKED'
              : seat.kind === 'INTERNAL' && seat.cohort === 'INTERNAL'
                ? 'INTERNAL'
                : 'OTHER',
        },
        requestId,
      },
      { headers },
    );
  } catch (error) {
    const mapped = toApiError(error, requestId);
    return Response.json(mapped.body, { status: mapped.status, headers });
  }
}
