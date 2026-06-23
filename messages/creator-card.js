const CreatorCardMessages = {
  SLUG_TAKEN: 'Slug is already taken',
  ACCESS_CODE_REQUIRED_WHEN_PRIVATE: 'access_code is required when access_type is private',
  ACCESS_CODE_ONLY_ON_PRIVATE: 'access_code can only be set on private cards',
  CARD_NOT_FOUND: 'Creator card not found',
  CARD_DRAFT_NOT_FOUND: 'Creator card not found',
  CARD_IS_PRIVATE: 'This card is private. An access code is required',
  INVALID_ACCESS_CODE: 'Invalid access code',
  CREATOR_REF_REQUIRED: 'creator_reference is required',
  CREATOR_REF_INVALID: 'creator_reference must be exactly 20 characters',
};

module.exports = CreatorCardMessages;
