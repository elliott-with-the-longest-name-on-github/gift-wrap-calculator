<script lang="ts">
	interface Props {
		length: number | null;
		width: number | null;
		height: number | null;
		color: string;
		format: (value: number) => string;
	}

	let { length, width, height, color, format }: Props = $props();

	const COS = Math.cos(Math.PI / 6);
	const SIN = 0.5;
	const VIEW_W = 240;
	const VIEW_H = 136;
	const PAD_X = 56;
	const PAD_Y = 14;

	const valid = (value: number | null): value is number => value != null && value > 0;

	const shape = $derived.by(() => {
		const known = [length, width, height].filter(valid);
		const guess = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 1;
		const raw = [length, width, height].map((v) => (valid(v) ? v : guess));
		// A sliver-thin side would vanish, so draw it at least a little thick.
		const largest = Math.max(...raw);
		const [l, w, h] = raw.map((v) => Math.max(v, largest * 0.04));

		const project = (x: number, y: number, z: number) => [(x - y) * COS, (x + y) * SIN - z];
		const corners = {
			top: [project(0, 0, h), project(l, 0, h), project(l, w, h), project(0, w, h)],
			left: [project(0, w, 0), project(l, w, 0), project(l, w, h), project(0, w, h)],
			right: [project(l, 0, 0), project(l, w, 0), project(l, w, h), project(l, 0, h)]
		};
		const points = Object.values(corners).flat();
		const xs = points.map(([x]) => x);
		const ys = points.map(([, y]) => y);
		const minX = Math.min(...xs);
		const minY = Math.min(...ys);
		const spanX = Math.max(...xs) - minX;
		const spanY = Math.max(...ys) - minY;
		const scale = Math.min((VIEW_W - PAD_X * 2) / spanX, (VIEW_H - PAD_Y * 2 - 8) / spanY);
		const offsetX = (VIEW_W - spanX * scale) / 2;
		const offsetY = (VIEW_H - 8 - spanY * scale) / 2;
		const fit = ([x, y]: number[]) => [(x - minX) * scale + offsetX, (y - minY) * scale + offsetY];

		const faces = Object.fromEntries(
			Object.entries(corners).map(([name, list]) => [
				name,
				list
					.map((p) =>
						fit(p)
							.map((n) => n.toFixed(2))
							.join(',')
					)
					.join(' ')
			])
		) as Record<keyof typeof corners, string>;

		const mid = (a: number[], b: number[]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
		const frontBottom = fit(project(l, w, 0));
		const lengthAt = mid(fit(project(0, w, 0)), frontBottom);
		const widthAt = mid(fit(project(l, 0, 0)), frontBottom);
		const heightAt = mid(fit(project(l, 0, 0)), fit(project(l, 0, h)));

		return {
			faces,
			labels: [
				{ key: 'length', value: length, x: lengthAt[0] - 4, y: lengthAt[1] + 14, anchor: 'end' },
				{ key: 'width', value: width, x: widthAt[0] + 4, y: widthAt[1] + 14, anchor: 'start' },
				{ key: 'height', value: height, x: heightAt[0] + 5, y: heightAt[1], anchor: 'start' }
			]
		};
	});

	const complete = $derived(valid(length) && valid(width) && valid(height));
	const description = $derived(
		complete
			? `Box shape: ${format(length!)} long, ${format(width!)} wide, ${format(height!)} tall`
			: 'Box shape preview, waiting for all three measurements'
	);
</script>

<svg
	class="box-preview"
	data-incomplete={complete ? undefined : ''}
	viewBox="0 0 {VIEW_W} {VIEW_H}"
	role="img"
	aria-label={description}
	style:--gift-color={color}
>
	<polygon class="box-face box-top" points={shape.faces.top} />
	<polygon class="box-face box-left" points={shape.faces.left} />
	<polygon class="box-face box-right" points={shape.faces.right} />
	{#each shape.labels as label (label.key)}
		<text x={label.x} y={label.y} text-anchor={label.anchor} class="box-label">
			{valid(label.value) ? format(label.value) : '?'}
		</text>
	{/each}
</svg>
