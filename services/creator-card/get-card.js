const validator = require('@app-core/validator');
const { throwAppError } = require('@app-core/errors');
const getModel = require('@app-core/repository-factory/get-model');

const CreatorCard = getModel('CreatorCard');
const { CreatorCardMessages } = require('@app/messages');

const spec = `root {
  slug string
  access_code? string
}`;

const parsedSpec = validator.parse(spec);

function serializeCard(cardDoc, includeAccessCode = false) {
  const serialized = {
    id: cardDoc._id,
    title: cardDoc.title,
    description: cardDoc.description || null,
    slug: cardDoc.slug,
    creator_reference: cardDoc.creator_reference,
    links: (cardDoc.links || []).map((link) => ({
      title: link.title,
      url: link.url,
    })),
    service_rates:
      cardDoc.service_rates && cardDoc.service_rates.rates && cardDoc.service_rates.rates.length
        ? {
            currency: cardDoc.service_rates.currency,
            rates: cardDoc.service_rates.rates.map((rate) => ({
              name: rate.name,
              description: rate.description || null,
              amount: rate.amount,
            })),
          }
        : null,
    status: cardDoc.status,
    access_type: cardDoc.access_type,
    created: cardDoc.created,
    updated: cardDoc.updated,
    deleted: cardDoc.deleted,
  };

  if (includeAccessCode) {
    serialized.access_code = cardDoc.access_code || null;
  }

  return serialized;
}

async function getCard(serviceData) {
  // Step 1: Validate input
  const data = validator.validate(serviceData, parsedSpec);

  // Step 2: Query card by slug where deleted is null
  const card = await CreatorCard.findOne({ slug: data.slug, deleted: null });
  if (!card) {
    throwAppError(CreatorCardMessages.CARD_NOT_FOUND, 'NF01');
  }

  // Step 3: Check draft status
  if (card.status === 'draft') {
    throwAppError(CreatorCardMessages.CARD_DRAFT_NOT_FOUND, 'NF02');
  }

  // Step 4: Validate access control
  if (card.access_type === 'private') {
    if (!data.access_code) {
      throwAppError(CreatorCardMessages.CARD_IS_PRIVATE, 'AC03');
    }
    if (data.access_code !== card.access_code) {
      throwAppError(CreatorCardMessages.INVALID_ACCESS_CODE, 'AC04');
    }
  }

  const response = serializeCard(card, false);

  return response;
}

module.exports = getCard;
