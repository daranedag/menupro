import SolutionPage from '@/components/marketing/SolutionPage';
import { solutions, marketingMetadata } from '@/lib/marketing.mjs';
const solution = solutions[0];
export const metadata = marketingMetadata(solution.path, solution.title, solution.description);
export default function DigitalMenu() { return <SolutionPage solution={solution}/>; }
