const { expect } = require('chai');
const { MockModels } = require('@app/mock-models');

let db = [];

if (process.env.USE_MOCK_MODEL === '1') {
  // Redefine MockModels.CreatorCard to a custom constructor that handles local in-memory DB operations
  const mockCreatorCardConstructor = function (data) {
    const doc = {
      ...data,
      async save() {
        const idx = db.findIndex((c) => c._id === this._id);
        if (idx !== -1) {
          db[idx] = { ...this };
        } else {
          db.push(this);
        }
        return this;
      },
    };
    return doc;
  };

  mockCreatorCardConstructor.findOne = async function (query) {
    const found = db.find((card) => {
      if (query.slug !== undefined && card.slug !== query.slug) return false;
      if (query.deleted !== undefined) {
        if (query.deleted === null && card.deleted !== null) return false;
      }
      return true;
    });
    if (!found) return null;
    return {
      ...found,
      async save() {
        const idx = db.findIndex((c) => c._id === this._id);
        if (idx !== -1) {
          db[idx] = { ...this };
        }
        return this;
      },
    };
  };

  mockCreatorCardConstructor.exists = async function (query) {
    return db.some((card) => {
      if (query.slug !== undefined && card.slug !== query.slug) return false;
      if (query.deleted !== undefined) {
        if (query.deleted === null && card.deleted !== null) return false;
      }
      return true;
    });
  };

  MockModels.CreatorCard = mockCreatorCardConstructor;
}

const createCard = require('../services/creator-card/create-card');
const getCard = require('../services/creator-card/get-card');
const deleteCard = require('../services/creator-card/delete-card');

describe('Creator Card Microservice API Services', () => {
  beforeEach(() => {
    db = []; // Reset database before each test
  });

  it('Test Case 1 - Full creation (public card)', async () => {
    const payload = {
      title: 'George Cooks',
      description: 'Weekly cooking podcast',
      slug: 'george-cooks',
      creator_reference: 'crt_8f2k1m9x4p7w3q5z',
      links: [{ title: 'YouTube', url: 'https://youtube.com/@georgecooks' }],
      service_rates: {
        currency: 'NGN',
        rates: [{ name: 'IG Story Post', description: 'One story mention', amount: 5000000 }],
      },
      status: 'published',
    };

    const res = await createCard(payload);
    expect(res.id).to.be.a('string');
    expect(res.title).to.equal('George Cooks');
    expect(res.slug).to.equal('george-cooks');
    expect(res.access_type).to.equal('public');
    expect(res.access_code).to.equal(null);
    expect(res._id).to.equal(undefined); // Should expose id, not _id
  });

  it('Test Case 2 - Slug auto-generation', async () => {
    const payload = {
      title: 'Ada Designs Things',
      creator_reference: 'crt_a1b2c3d4e5f6g7h8',
      status: 'published',
    };

    const res = await createCard(payload);
    expect(res.slug).to.equal('ada-designs-things');
  });

  it('Test Case 3 - Private card creation', async () => {
    const payload = {
      title: 'VIP Rate Card',
      creator_reference: 'crt_x9y8z7w6v5u4t3s2',
      status: 'published',
      access_type: 'private',
      access_code: 'A1B2C3',
    };

    const res = await createCard(payload);
    expect(res.access_type).to.equal('private');
    expect(res.access_code).to.equal('A1B2C3');
  });

  it('Test Case 4 - Retrieving a public published card', async () => {
    // First create the card
    await createCard({
      title: 'George Cooks',
      slug: 'george-cooks',
      creator_reference: 'crt_8f2k1m9x4p7w3q5z',
      status: 'published',
    });

    const res = await getCard({ slug: 'george-cooks' });
    expect(res.title).to.equal('George Cooks');
    expect(res.access_code).to.equal(undefined); // access_code field must be omitted entirely
    expect(res.id).to.be.a('string');
    expect(res._id).to.equal(undefined);
  });

  it('Test Case 5 - Retrieving a private card with correct pin', async () => {
    await createCard({
      title: 'VIP Rate Card',
      slug: 'vip-rate-card',
      creator_reference: 'crt_x9y8z7w6v5u4t3s2',
      status: 'published',
      access_type: 'private',
      access_code: 'A1B2C3',
    });

    const res = await getCard({ slug: 'vip-rate-card', access_code: 'A1B2C3' });
    expect(res.title).to.equal('VIP Rate Card');
    expect(res.access_code).to.equal(undefined); // Should still be omitted from public retrieval response
  });

  it('Test Case 6 - Deleting a card', async () => {
    await createCard({
      title: 'Ada Designs Things',
      slug: 'ada-designs-things',
      creator_reference: 'crt_a1b2c3d4e5f6g7h8',
      status: 'published',
    });

    const res = await deleteCard({
      slug: 'ada-designs-things',
      creator_reference: 'crt_a1b2c3d4e5f6g7h8',
    });

    expect(res.slug).to.equal('ada-designs-things');
    expect(res.deleted).to.be.a('number');
  });

  it('Test Case 7 - Duplicate slug', async () => {
    await createCard({
      title: 'George Cooks',
      slug: 'george-cooks',
      creator_reference: 'crt_8f2k1m9x4p7w3q5z',
      status: 'published',
    });

    try {
      await createCard({
        title: 'Another George',
        slug: 'george-cooks',
        creator_reference: 'crt_m1n2b3v4c5x6z7l8',
        status: 'published',
      });
      throw new Error('Should have failed');
    } catch (err) {
      expect(err.errorCode).to.equal('SL02');
    }
  });

  it('Test Case 8 - Missing access_code on private card', async () => {
    try {
      await createCard({
        title: 'Secret Card',
        creator_reference: 'crt_q1w2e3r4t5y6u7i8',
        status: 'published',
        access_type: 'private',
      });
      throw new Error('Should have failed');
    } catch (err) {
      expect(err.errorCode).to.equal('AC01');
    }
  });

  it('Test Case 9 - access_code on a public card', async () => {
    try {
      await createCard({
        title: 'Public Card',
        creator_reference: 'crt_q1w2e3r4t5y6u7i8',
        status: 'published',
        access_type: 'public',
        access_code: 'A1B2C3',
      });
      throw new Error('Should have failed');
    } catch (err) {
      expect(err.errorCode).to.equal('AC05');
    }
  });

  it('Test Case 10 - Framework validation failure', async () => {
    try {
      await createCard({
        title: 'Bad Status Card',
        creator_reference: 'crt_q1w2e3r4t5y6u7i8',
        status: 'archived', // Invalid enum value
      });
      throw new Error('Should have failed');
    } catch (err) {
      expect(err.errorCode).to.equal('SPCL_VALIDATION');
    }
  });

  it('Test Case 11 - Retrieving a non-existent card', async () => {
    try {
      await getCard({ slug: 'does-not-exist-123' });
      throw new Error('Should have failed');
    } catch (err) {
      expect(err.errorCode).to.equal('NF01');
    }
  });

  it('Test Case 12 - Retrieving a draft card', async () => {
    await createCard({
      title: 'Draft Card',
      slug: 'my-draft-card',
      creator_reference: 'crt_8f2k1m9x4p7w3q5z',
      status: 'draft',
    });

    try {
      await getCard({ slug: 'my-draft-card' });
      throw new Error('Should have failed');
    } catch (err) {
      expect(err.errorCode).to.equal('NF02');
    }
  });

  it('Test Case 13 - Retrieving a private card without a pin', async () => {
    await createCard({
      title: 'VIP Rate Card',
      slug: 'vip-rate-card',
      creator_reference: 'crt_x9y8z7w6v5u4t3s2',
      status: 'published',
      access_type: 'private',
      access_code: 'A1B2C3',
    });

    try {
      await getCard({ slug: 'vip-rate-card' });
      throw new Error('Should have failed');
    } catch (err) {
      expect(err.errorCode).to.equal('AC03');
    }
  });

  it('Test Case 14 - Retrieving a private card with a wrong pin', async () => {
    await createCard({
      title: 'VIP Rate Card',
      slug: 'vip-rate-card',
      creator_reference: 'crt_x9y8z7w6v5u4t3s2',
      status: 'published',
      access_type: 'private',
      access_code: 'A1B2C3',
    });

    try {
      await getCard({ slug: 'vip-rate-card', access_code: 'WRONG1' });
      throw new Error('Should have failed');
    } catch (err) {
      expect(err.errorCode).to.equal('AC04');
    }
  });

  it('Test Case 15 - Deleting a non-existent card', async () => {
    try {
      await deleteCard({ slug: 'does-not-exist-123', creator_reference: 'crt_q1w2e3r4t5y6u7i8' });
      throw new Error('Should have failed');
    } catch (err) {
      expect(err.errorCode).to.equal('NF01');
    }
  });

  it('Test Case 16 - Retrieving a deleted card', async () => {
    await createCard({
      title: 'Ada Designs Things',
      slug: 'ada-designs-things',
      creator_reference: 'crt_a1b2c3d4e5f6g7h8',
      status: 'published',
    });

    await deleteCard({
      slug: 'ada-designs-things',
      creator_reference: 'crt_a1b2c3d4e5f6g7h8',
    });

    try {
      await getCard({ slug: 'ada-designs-things' });
      throw new Error('Should have failed');
    } catch (err) {
      expect(err.errorCode).to.equal('NF01');
    }
  });
});
