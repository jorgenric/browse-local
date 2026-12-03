// Browse Local's background worker (decision 0036): a second process from the same image as the web app
// (decision 0033). The job queue (pg-boss) and its schedules arrive with TODO B-38; until then it starts, reports
// that it has no jobs, and exits.
const jobs: string[] = [];

export function describeWorker(): string {
  return jobs.length ? `worker: ${jobs.length} job types` : 'worker: no jobs yet';
}

console.log(describeWorker());
