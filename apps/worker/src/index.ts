// Browse Local's background worker (decision 0036): a second process from the same image as the web app
// (decision 0033). The job queue (pg-boss) and its schedules arrive with TODO B-38. Until then it starts, says it has no
// jobs, and stays running until it's told to stop, so hosts don't restart it in a loop. WORKER_ONCE=1 exits at once.
const jobs: string[] = [];

export function describeWorker(): string {
  return jobs.length ? `worker: ${jobs.length} job types` : 'worker: no jobs yet';
}

console.log(describeWorker());

if (process.env.WORKER_ONCE !== '1') {
  const idle = setInterval(() => {}, 60_000);
  const stop = (signal: string) => {
    clearInterval(idle);
    console.log(`worker: stopping (${signal})`);
    process.exit(0);
  };
  process.on('SIGTERM', () => stop('SIGTERM'));
  process.on('SIGINT', () => stop('SIGINT'));
}
