// The OpenSearch engine of `docker/docker-compose.yml`, through the Elasticsearch adapter.
import { engine } from './elasticsearch.ts'

/** OpenSearch in Docker. It runs when `OPENSEARCH_URL` is set. */
export default engine('opensearch', 'OPENSEARCH_URL')
