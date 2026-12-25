/* A read's answer that is not a failure: the publication holds none of this data for the ticker (an index's trade flow, a
   stock without an events file). Every other rejection is a read that failed (the network, a refusal, a damaged file) and
   says so: "could not be loaded", never "no data" (ERRORS M1406). */
export class NotPublished extends Error {}
