import { Router } from 'express';
import * as calls from '../controllers/call.controller.js';
import * as conversations from '../controllers/conversation.controller.js';
import * as messages from '../controllers/message.controller.js';
import { protectRoute } from '../middleware/protectRoute.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../schemas/common.schemas.js';
import {
  addMembersSchema,
  directConversationSchema,
  groupConversationSchema,
  listCallsSchema,
  listMessagesSchema,
  memberParams,
  renameConversationSchema,
  sendMessageSchema,
} from '../schemas/conversation.schemas.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.use(protectRoute);

router.get('/calls', validate({ query: listCallsSchema }), asyncHandler(calls.list));
router.get('/', asyncHandler(conversations.list));
router.post('/direct', validate({ body: directConversationSchema }), asyncHandler(conversations.createDirect));
router.post('/group', validate({ body: groupConversationSchema }), asyncHandler(conversations.createGroup));
router.patch(
  '/:id',
  validate({ params: idParams, body: renameConversationSchema }),
  asyncHandler(conversations.rename),
);
router.post(
  '/:id/members',
  validate({ params: idParams, body: addMembersSchema }),
  asyncHandler(conversations.addMembers),
);
router.delete('/:id/members/:userId', validate({ params: memberParams }), asyncHandler(conversations.removeMember));

router.get(
  '/:id/messages',
  validate({ params: idParams, query: listMessagesSchema }),
  asyncHandler(messages.list),
);
router.post('/:id/messages', validate({ params: idParams, body: sendMessageSchema }), asyncHandler(messages.send));
router.post('/:id/read', validate({ params: idParams }), asyncHandler(messages.markRead));

export default router;
