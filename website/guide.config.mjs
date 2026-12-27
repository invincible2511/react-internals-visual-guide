/** Everything that differs between the three guides. The rest of website/ is the same in each repo. */
export default {
	repo: 'react-internals-visual-guide',
	title: 'React Internals Visual Guide',
	description:
		'How React works under the hood, explained with diagrams and runnable examples: rendering, reconciliation, keys, Fiber, hooks, effects, memoization, Suspense, context and events.',
	heroTitle: 'How React works under the hood',
	tagline: 'What happens between setState and the pixels on screen, one mechanism per chapter, with diagrams and runnable examples.',
	topic: 'React (software)',
	topicUrl: 'https://react.dev/',
	// Starlight accent scales. dark: low is a tinted background, high is text on dark. light: the reverse.
	accent: {
		dark: { low: '#25224d', mid: '#8b85ff', high: '#d6d3ff' },
		light: { low: '#e8e6ff', mid: '#5146d8', high: '#2b2378' },
	},
	sidebarExtra: [{ label: 'Start here', items: ['how-to-read'] }],
	notice: 'Not affiliated with the React team or Meta.',
	// Shown in the home page hero and on social images. File: public/mascot.svg.
	mascot: {
		alt: 'React logo',
		credit:
			'The React logo is shown only to name the topic and belongs to its owners.',
	},
};
