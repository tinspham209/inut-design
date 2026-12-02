import React, { useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";
import FormField from "part:@sanity/components/formfields/default";
import { withDocument } from "part:@sanity/form-builder";

const KEYCHAIN_DOC_ID_PATTERN =
	/^keychainDesign\.([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i;

const Row = styled.div`
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 8px;
`;

const UrlInput = styled.input`
	flex: 1 1 280px;
	min-width: 0;
	padding: 8px 10px;
	font-size: 13px;
	font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
	color: #1f2937;
	background: #f9fafb;
	border: 1px solid #d1d5db;
	border-radius: 4px;
`;

const ActionLink = styled.a`
	display: inline-flex;
	align-items: center;
	padding: 8px 12px;
	font-size: 13px;
	font-weight: 600;
	line-height: 1.2;
	color: #ffffff;
	background: #2276fc;
	border: 1px solid #2276fc;
	border-radius: 4px;
	text-decoration: none;
	white-space: nowrap;

	&:hover {
		background: #1b63d6;
		border-color: #1b63d6;
	}
`;

const ActionButton = styled.button`
	display: inline-flex;
	align-items: center;
	padding: 8px 12px;
	font-size: 13px;
	font-weight: 600;
	line-height: 1.2;
	color: ${(props) => (props.disabled ? "#9ca3af" : "#1f2937")};
	background: ${(props) => (props.disabled ? "#f3f4f6" : "#ffffff")};
	border: 1px solid ${(props) => (props.disabled ? "#e5e7eb" : "#d1d5db")};
	border-radius: 4px;
	cursor: ${(props) => (props.disabled ? "not-allowed" : "pointer")};
	white-space: nowrap;

	&:hover:not(:disabled) {
		background: #f9fafb;
		border-color: #9ca3af;
	}
`;

function resolveBuilderUrl(documentId) {
	if (typeof documentId !== "string") return "";
	const normalizedId = documentId.replace(/^drafts\./, "");
	const match = normalizedId.match(KEYCHAIN_DOC_ID_PATTERN);
	if (!match) return "";
	const siteOrigin = (
		(typeof process !== "undefined" && process.env && process.env.SANITY_STUDIO_SITE_URL) ||
		"https://inutdesign.com"
	).replace(/\/+$/, "");
	return `${siteOrigin}/builder/keychain?design=${match[1]}`;
}

const BuilderQuickOpenInput = React.forwardRef(function BuilderQuickOpenInput(props, ref) {
	const { type, level, markers, presence, compareValue, document } = props;
	const [copied, setCopied] = useState(false);
	const resetTimerRef = useRef(null);
	const resolvedUrl = resolveBuilderUrl(document && document._id);

	useEffect(() => {
		return () => {
			if (resetTimerRef.current) {
				clearTimeout(resetTimerRef.current);
			}
		};
	}, []);

	const handleCopy = async () => {
		if (!resolvedUrl) return;
		try {
			if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
				await navigator.clipboard.writeText(resolvedUrl);
				setCopied(true);
				if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
				resetTimerRef.current = setTimeout(() => setCopied(false), 2000);
			}
		} catch (error) {
			// Clipboard write may be blocked; URL remains selectable in the read-only input.
		}
	};

	return (
		<FormField
			label={(type && type.title) || "Link mở nhanh thiết kế"}
			description={type && type.description}
			level={level}
			markers={markers}
			presence={presence}
			compareValue={compareValue}
		>
			<Row>
				<UrlInput
					ref={ref}
					type="text"
					readOnly
					value={resolvedUrl || "Chưa có mã thiết kế hợp lệ (keychainDesign.<uuid>)"}
					onFocus={(event) => event.target.select()}
					aria-label="Link mở nhanh thiết kế"
				/>
				{resolvedUrl ? (
					<ActionLink href={resolvedUrl} target="_blank" rel="noopener noreferrer">
						Mở thiết kế ↗
					</ActionLink>
				) : (
					<ActionButton type="button" disabled>
						Mở thiết kế ↗
					</ActionButton>
				)}
				<ActionButton type="button" disabled={!resolvedUrl} onClick={handleCopy}>
					{copied ? "Đã sao chép" : "Sao chép link"}
				</ActionButton>
			</Row>
		</FormField>
	);
});

BuilderQuickOpenInput.displayName = "BuilderQuickOpenInput";

BuilderQuickOpenInput.propTypes = {
	type: PropTypes.shape({
		title: PropTypes.string,
		description: PropTypes.string,
	}),
	level: PropTypes.number,
	markers: PropTypes.arrayOf(PropTypes.object),
	presence: PropTypes.arrayOf(PropTypes.object),
	compareValue: PropTypes.string,
	document: PropTypes.shape({
		_id: PropTypes.string,
	}),
};

BuilderQuickOpenInput.defaultProps = {
	type: undefined,
	level: 0,
	markers: undefined,
	presence: undefined,
	compareValue: undefined,
	document: undefined,
};

export default withDocument(BuilderQuickOpenInput);
