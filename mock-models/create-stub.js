const createStubsDecorator = require('./create-stubs-decorator');

function createStubObject(defaultData) {
  const collection = [];

  const createDocument = (overwrites) => {
    const doc = {
      ...defaultData,
      ...overwrites,
    };
    doc.save = async function () {
      const idx = collection.findIndex((c) => c._id === this._id);
      if (idx !== -1) {
        collection[idx] = { ...this };
      } else {
        collection.push(this);
      }
      return this;
    };
    return doc;
  };

  const dataStubs = {
    create: {},
    createMany: {},
    findOne: {},
    findMany: {},
    updateOne: {},
    updateMany: {},
    deleteOne: {},
    raw: {},
    createDocument,
  };

  dataStubs.create.default = function (data) {
    const doc = createDocument(data);
    collection.push(doc);
    return doc;
  };

  dataStubs.createMany.default = function (data) {
    const docs = data.entries.map(createDocument);
    collection.push(...docs);
    return docs;
  };

  dataStubs.findOne.default = function (configuration) {
    const query = configuration?.query || configuration || {};
    const found = collection.find((item) =>
      Object.keys(query).every((key) => item[key] === query[key])
    );
    return found ? createDocument(found) : null;
  };

  dataStubs.findMany.default = function (configuration) {
    const query = configuration?.query || configuration || {};
    const found = collection.filter((item) =>
      Object.keys(query).every((key) => item[key] === query[key])
    );
    return found.map(createDocument);
  };

  dataStubs.updateOne.default = function (configuration) {
    const query = configuration?.query || {};
    const update = configuration?.update || {};
    const idx = collection.findIndex((item) =>
      Object.keys(query).every((key) => item[key] === query[key])
    );
    if (idx !== -1) {
      Object.assign(collection[idx], update);
      return { updated: true };
    }
    return { updated: false };
  };

  dataStubs.deleteOne.default = function (configuration) {
    const query = configuration?.query || configuration || {};
    const idx = collection.findIndex((item) =>
      Object.keys(query).every((key) => item[key] === query[key])
    );
    if (idx !== -1) {
      collection.splice(idx, 1);
      return { deletedCount: 1 };
    }
    return { deletedCount: 0 };
  };

  dataStubs.raw.default = {
    countDocuments: (query) => {
      if (!query) return collection.length;
      return collection.filter((item) =>
        Object.keys(query).every((key) => item[key] === query[key])
      ).length;
    },
  };

  return dataStubs;
}

module.exports = (defaultData) => {
  const dataStubs = createStubObject(defaultData);

  return {
    ...dataStubs,
    configureStubs: createStubsDecorator(dataStubs, {
      keyPattern: { fieldA: 1, fieldB: 1 },
    }),
  };
};
