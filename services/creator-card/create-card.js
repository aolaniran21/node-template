const validator = require('@app-core/validator');
const { throwAppError } = require('@app-core/errors');
const { ulid } = require('@app-core/randomness');
const getModel = require('@app-core/repository-factory/get-model');

const CreatorCard = getModel('CreatorCard');
const { CreatorCardMessages } = require('@app/messages');

const spec = `root {
  title string<minLength:3|maxLength:100>
  description? string<maxLength:500>
  slug? string<minLength:5|maxLength:50>
  creator_reference string<length:20>
  links[]? {
    title string<minLength:1|maxLength:100>
    url string<maxLength:200>
  }
  service_rates? {
    currency string(NGN|USD|GBP|GHS)
    rates[] {
      name string<minLength:3|maxLength:100>
      description? string<maxLength:250>
      amount number<min:1>
    }
  }
  status string(draft|published)
  access_type? string(public|private)
  access_code? string
}`;

const parsedSpec = validator.parse(spec);

function isAlphanumeric(str) {
  const allowed = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  for (let i = 0; i < str.length; i++) {
    if (allowed.indexOf(str[i]) === -1) return false;
  }
  return true;
}

function generateRandomSuffix(length = 6) {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    const idx = Math.floor(Math.random() * chars.length);
    result += chars[idx];
  }
  return result;
}

async function autoGenerateSlug(title) {
  let slug = title.toLowerCase();

  // Replace whitespace with hyphens
  let temp = '';
  for (let i = 0; i < slug.length; i++) {
    const char = slug[i];
    if (char === ' ' || char === '\t' || char === '\n' || char === '\r') {
      temp += '-';
    } else {
      temp += char;
    }
  }
  slug = temp;

  // Remove any characters that are not letters, numbers, hyphens, or underscores
  const allowed = 'abcdefghijklmnopqrstuvwxyz0123456789-_';
  let filtered = '';
  for (let i = 0; i < slug.length; i++) {
    const char = slug[i];
    if (allowed.indexOf(char) !== -1) {
      filtered += char;
    }
  }
  slug = filtered;

  if (slug.length < 5 || (await CreatorCard.findOne({ slug, deleted: null }))) {
    slug = `${slug}-${generateRandomSuffix(6)}`;
    // eslint-disable-next-line no-await-in-loop
    while (await CreatorCard.findOne({ slug, deleted: null })) {
      slug = `${slug}-${generateRandomSuffix(6)}`;
    }
  }

  return slug;
}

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

async function createCard(serviceData) {
  // Step 1: Validate input data
  const data = validator.validate(serviceData, parsedSpec);

  // Validate service_rates.rates is non-empty if service_rates is present
  if (data.service_rates && (!data.service_rates.rates || data.service_rates.rates.length === 0)) {
    throwAppError(
      'service_rates.rates must be a non-empty array when service_rates is provided',
      'SPCL_VALIDATION'
    );
  }

  // Validate link URLs start with http:// or https://
  if (data.links && data.links.length > 0) {
    for (let i = 0; i < data.links.length; i++) {
      const { url } = data.links[i];
      if (!url.startsWith('http://') && !url.startsWith('https://')) {
        throwAppError(`links[${i}].url must start with http:// or https://`, 'SPCL_VALIDATION');
      }
    }
  }

  // Determine access_type and validate access_code rules
  const accessType = data.access_type || 'public';
  if (accessType === 'private') {
    if (!data.access_code) {
      throwAppError(CreatorCardMessages.ACCESS_CODE_REQUIRED_WHEN_PRIVATE, 'AC01');
    }
    if (data.access_code.length !== 6 || !isAlphanumeric(data.access_code)) {
      throwAppError('access_code must be exactly 6 alphanumeric characters', 'SPCL_VALIDATION');
    }
  } else if (
    data.access_code !== undefined &&
    data.access_code !== null &&
    data.access_code !== ''
  ) {
    throwAppError(CreatorCardMessages.ACCESS_CODE_ONLY_ON_PRIVATE, 'AC05');
  }

  // Determine slug
  let slug;
  if (data.slug) {
    // Validate characters
    const allowed = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_';
    for (let i = 0; i < data.slug.length; i++) {
      if (allowed.indexOf(data.slug[i]) === -1) {
        throwAppError(
          'slug must contain only letters, numbers, hyphens, and underscores',
          'SPCL_VALIDATION'
        );
      }
    }

    const exists = await CreatorCard.findOne({ slug: data.slug, deleted: null });
    if (exists) {
      throwAppError(CreatorCardMessages.SLUG_TAKEN, 'SL02');
    }
    slug = data.slug;
  } else {
    slug = await autoGenerateSlug(data.title);
  }

  const newCardId = ulid();
  const cardData = {
    _id: newCardId,
    title: data.title,
    description: data.description || null,
    slug,
    creator_reference: data.creator_reference,
    links: data.links || [],
    service_rates: data.service_rates || null,
    status: data.status,
    access_type: accessType,
    access_code: accessType === 'private' ? data.access_code : null,
    created: Date.now(),
    updated: Date.now(),
    deleted: null,
  };

  const card = new CreatorCard(cardData);
  const createdCard = await card.save();

  const response = serializeCard(createdCard, true);

  return response;
}

module.exports = createCard;
