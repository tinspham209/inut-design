import { useSubmitQuoteRequest } from "@/hooks/useSubmitQuoteRequest";
import { usePhoneZaloCheck } from "@/hooks/usePhoneZaloCheck";
import { semanticQuoteRequestInput } from "@/utils/quoteRequest";
import {
	CreateQuoteRequestInput,
	DesignStatusValue,
	PriorityLevelValue,
	UsagePurposeValue,
} from "@/models/quoteRequest";
import { COLOR_CODE } from "@/utils";
import { isZaloPhoneCheckEnabled } from "@/utils/env-const";
import { trackEvent, trackFormSubmit } from "@/utils/analytics";
import { trackUmamiEvent } from "@/utils/umamiAnalytics";
import { initialQuoteQuantity, quoteQuantityChoices } from "@/utils/quoteFormOptions";
import { createQuoteFormJourney } from "@/utils/quoteFormAnalytics";
import { isValidVietnamesePhone, normalizePhone } from "@/utils/phone";
import useDialogSlice from "@/store/dialog/slice";
import { DIALOG_TYPES } from "@/store/dialog/type";
import {
	Alert,
	Autocomplete,
	Button,
	Card,
	CardContent,
	Checkbox,
	Chip,
	Stack,
	CircularProgress,
	FormControl,
	FormControlLabel,
	FormLabel,
	Grid,
	Link as MuiLink,
	Radio,
	RadioGroup,
	TextareaAutosize,
	TextField,
	Typography,
} from "@mui/material";
import Link from "next/link";
import { useRouter } from "next/router";
import React, { useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import toast from "react-hot-toast";

const USAGE_PURPOSE_OPTIONS = [
	{ title: "Sticker", value: UsagePurposeValue.STICKER },
	{ title: "Sticker sheet", value: UsagePurposeValue.STICKER_SHEET },
	{ title: "Sticker magnet", value: UsagePurposeValue.STICKER_MAGNET },
	{ title: "Sticker diecut", value: UsagePurposeValue.STICKER_DIECUT },
	{ title: "Sticker kisscut", value: UsagePurposeValue.STICKER_KISSCUT },

	{ title: "Móc khóa mica", value: UsagePurposeValue.MOC_KHOA_MICA },
	{ title: "Pin cài áo mica", value: UsagePurposeValue.PIN_CAI_AO_MICA },
	{ title: "Acrylic magnet", value: UsagePurposeValue.ACRYLIC_MAGNET },

	{ title: "Bật lửa custom theo yêu cầu", value: UsagePurposeValue.LIGHTER_CUSTOMIZE },
	{ title: "Skin laptop custom theo yêu cầu", value: UsagePurposeValue.LAPTOP_CUSTOMIZE },
	{ title: "Nút phím custom theo yêu cầu", value: UsagePurposeValue.MACNUT_CUSTOMIZE },
	{ title: "Skin phone custom theo yêu cầu", value: UsagePurposeValue.PHONE_CUSTOMIZE },

	{
		title: "Thiết kế in ấn cửa hàng trọn gói",
		value: UsagePurposeValue.THIET_KE_IN_AN_CUA_HANG_TRON_GOI,
	},
	{ title: "Sự Kiện Trọn Gói", value: UsagePurposeValue.SU_KIEN_TRON_GOI },

	{ title: "Banner & Standee", value: UsagePurposeValue.BANNER_STANDEE },
	{ title: "Poster & Decal", value: UsagePurposeValue.POSTER_DECAL },
	{ title: "Hashtag Cầm Tay", value: UsagePurposeValue.HASHTAG_CAM_TAY },

	{ title: "Thiết Kế & In Menu", value: UsagePurposeValue.THIET_KE_IN_MENU },
	{ title: "Decal Nhãn Mác", value: UsagePurposeValue.DECAL_NHAN_MAC },
	{ title: "Hộp Sản Phẩm", value: UsagePurposeValue.HOP_SAN_PHAM },
	{ title: "Tem Bảo Hành", value: UsagePurposeValue.TEM_BAO_HANH },
	{ title: "Nhãn dán bao bì", value: UsagePurposeValue.NHAN_DAN_BAO_BI },

	{ title: "In Card Visit", value: UsagePurposeValue.IN_CARD_VISIT },
	{ title: "In Catalogue, Brochure", value: UsagePurposeValue.CATALOGUE_BROCHURE },
	{
		title: "In Voucher, Vé Mời, Thẻ Tích Điểm, Tờ Rơi",
		value: UsagePurposeValue.IN_VOUCHER_VE_MOI_SU_KIEN_THE_TICH_DIEM,
	},
	{ title: "In Bì Thư", value: UsagePurposeValue.IN_BI_THU },
	{ title: "Giấy Khen & Giấy Chứng Nhận", value: UsagePurposeValue.GIAY_KHEN_GIAY_CHUNG_NHAN },
	{ title: "In ảnh", value: UsagePurposeValue.IN_ANH },
	{ title: "In Postcard", value: UsagePurposeValue.IN_POSTCARD },
	{ title: "Thank Card & Gift Card", value: UsagePurposeValue.THANK_CARD_GIFT_CARD },
	{ title: "Huy chương", value: UsagePurposeValue.HUY_CHUONG },
	{ title: "Sản Phẩm Decor", value: UsagePurposeValue.SAN_PHAM_DECOR },
	{ title: "Tấm Lót Bàn Ăn", value: UsagePurposeValue.TAM_LOT_BAN_AN },
	{ title: "Phiếu, Vé & Hóa Đơn GTGT", value: UsagePurposeValue.PHIEU_VE_HOA_DON_GTGT },
	{ title: "Sổ Tay, Kỷ Yếu & Sổ Bấm Ghim", value: UsagePurposeValue.SO_TAY_KY_YEU_SO_BAM_GHIM },
	{ title: "Bảng cứng in thông tin", value: UsagePurposeValue.BANG_CUNG_IN_THONG_TIN },

	// { title: "Kinh doanh", value: UsagePurposeValue.KINH_DOANH },
	// { title: "Cá nhân", value: UsagePurposeValue.CA_NHAN },
	{ title: "Khác", value: UsagePurposeValue.OTHER },
];

const DEVICE_MODEL_PURPOSE = [
	UsagePurposeValue.MACNUT_CUSTOMIZE,
	UsagePurposeValue.LAPTOP_CUSTOMIZE,
	UsagePurposeValue.PHONE_CUSTOMIZE,
];

const isSmallLighterQuote = (purpose: UsagePurposeValue, quantity: number) =>
	purpose === UsagePurposeValue.LIGHTER_CUSTOMIZE &&
	Number.isInteger(Number(quantity)) &&
	Number(quantity) >= 1 &&
	Number(quantity) < 10;

export default function QuoteRequestFormComponent() {
	const { submit, isSubmitting } = useSubmitQuoteRequest();
	const dialogSlice = useDialogSlice();
	const zaloConfirmRef = useRef(false);
	const submissionLockRef = useRef(false);
	const journeyRef = useRef(createQuoteFormJourney());
	const submissionAttemptRef = useRef<{ key: string; semantic: string } | null>(null);
	const [submitSuccess, setSubmitSuccess] = React.useState(false);
	const [isLoading, setIsLoading] = useState(false);
	const [manualLighterHelp, setManualLighterHelp] = useState(false);
	const [showOptionalDetails, setShowOptionalDetails] = useState(false);
	const quantityEditedRef = useRef(false);

	const router = useRouter();
	const fromQuery = router.query.from as string;
	const noteQuery = router.query.note as string;

	const {
		control,
		handleSubmit,
		watch,
		reset,
		setValue,
		formState: { errors },
	} = useForm<CreateQuoteRequestInput>({
		defaultValues: {
			customerName: "",
			companyBrand: "",
			phone: "",
			email: "",
			usagePurpose: undefined,
			usagePurposeOtherDetail: "",
			quantity: null,
			deviceModel: "",
			receiveQuoteChannel: "zalo",
			receiveQuoteChannelOtherDetail: "",
			designStatus: undefined,
			priorityLevel: PriorityLevelValue.BINH_THUONG,
			urgentDate: "",
			notes: "",
		},
	});

	const usagePurpose = watch("usagePurpose");
	const quantity = watch("quantity");
	const quantityChoices = quoteQuantityChoices(usagePurpose);
	const showLighterSuggestion = isSmallLighterQuote(usagePurpose, quantity);

	useEffect(() => {
		setManualLighterHelp(false);
	}, [usagePurpose, quantity]);

	const trackLighterChoice = (cta: string, confirmed?: boolean) => {
		const params = {
			cta,
			category: UsagePurposeValue.LIGHTER_CUSTOMIZE,
			quantity: Number(quantity),
			...(confirmed !== undefined ? { confirmed: String(confirmed) } : {}),
		};
		trackEvent("cta_click", params);
		trackUmamiEvent("cta_click", params);
	};
	const receiveQuoteChannel = watch("receiveQuoteChannel");
	const priorityLevel = watch("priorityLevel");
	const phoneValue = watch("phone");
	const { status: zaloStatus } = usePhoneZaloCheck(phoneValue);

	useEffect(() => {
		if (
			typeof fromQuery === "string" &&
			USAGE_PURPOSE_OPTIONS.some((option) => option.value === fromQuery)
		) {
			setValue("usagePurpose", fromQuery as UsagePurposeValue, { shouldValidate: true });
			if (!quantityEditedRef.current)
				setValue("quantity", initialQuoteQuantity(fromQuery as UsagePurposeValue));
		}
		if (typeof noteQuery === "string" && noteQuery) {
			setShowOptionalDetails(true);
			setValue("notes", noteQuery, { shouldValidate: true });
		}
	}, [fromQuery, noteQuery, setValue]);

	const handleSubmitForm = async (data: CreateQuoteRequestInput) => {
		journeyRef.current.start(data.usagePurpose);
		if (isSmallLighterQuote(data.usagePurpose, data.quantity) && !manualLighterHelp) {
			journeyRef.current.manualConfirmationRequired(data.usagePurpose);
			toast.error("Vui lòng xác nhận bạn cần INUT hỗ trợ thiết kế trước khi gửi báo giá.");
			return;
		}
		const normalizedPhone = normalizePhone(data.phone);
		const payload = { ...data, phone: normalizedPhone };

		if (
			receiveQuoteChannel === "zalo" &&
			isZaloPhoneCheckEnabled() &&
			!zaloConfirmRef.current &&
			!isSubmitting &&
			!isLoading &&
			!Object.values(dialogSlice.isVisible).some(Boolean)
		) {
			zaloConfirmRef.current = true;
			try {
				dialogSlice.showDialog({
					type: DIALOG_TYPES.YESNO_DIALOG,
					data: {
						title: "Xác nhận gửi qua Zalo",
						content: (
							<>
								<Typography variant="body1" gutterBottom>
									Số điện thoại của bạn: <b>{normalizedPhone}</b>
								</Typography>
								<Typography variant="body2">
									Để nhận được báo giá qua Zalo, vui lòng bật “Nhận tin nhắn từ người lạ” trong Cài
									đặt Zalo (Zalo → Cài đặt → Quyền riêng tư).
								</Typography>
							</>
						),
						okText: "Xác nhận gửi",
						cancelText: "Hủy",
						onOk: async () => {
							trackEvent("cta_click", { cta: "quote_form_zalo_confirm" });
							dialogSlice.hideDialog();
							zaloConfirmRef.current = false;
							await onSubmit(payload);
						},
						onCancel: () => {
							trackEvent("cta_click", { cta: "quote_form_zalo_cancel" });
							dialogSlice.hideDialog();
							zaloConfirmRef.current = false;
						},
					},
				});
			} catch {
				zaloConfirmRef.current = false;
			}
			return;
		}

		await onSubmit(payload);
	};

	const generateQuoteSubmissionKey = () => {
		if (typeof window !== "undefined" && typeof window.crypto?.randomUUID === "function") {
			return window.crypto.randomUUID();
		}
		return `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random()
			.toString(36)
			.slice(2)}`;
	};

	const onSubmit = async (data: CreateQuoteRequestInput) => {
		if (submissionLockRef.current) return;
		submissionLockRef.current = true;
		const semantic = semanticQuoteRequestInput(data);
		if (!submissionAttemptRef.current || submissionAttemptRef.current.semantic !== semantic) {
			submissionAttemptRef.current = {
				key: generateQuoteSubmissionKey(),
				semantic,
			};
		}

		let requestSucceeded = false;
		try {
			setIsLoading(true);
			await submit({
				input: data,
				idempotencyKey: submissionAttemptRef.current.key,
			});

			requestSucceeded = true;
			submissionAttemptRef.current = null;
			try {
				journeyRef.current.start(data.usagePurpose);
				trackFormSubmit("quote_request", data.usagePurpose);
			} catch {
				// Tracking failure must not turn a successful request into a failed request.
			}

			toast.success("Gửi yêu cầu báo giá thành công!");

			setSubmitSuccess(true);
			window.scrollTo(0, 0);
			setManualLighterHelp(false);
			quantityEditedRef.current = false;
			setShowOptionalDetails(false);
			reset();
		} catch (error) {
			if (!requestSucceeded) journeyRef.current.submitFailure(data.usagePurpose, error);
			console.error("Error submitting quote request:", error);
			toast.error("Có lỗi xảy ra. Vui lòng thử lại!");
		} finally {
			submissionLockRef.current = false;
			setIsLoading(false);
		}
	};

	if (submitSuccess) {
		return (
			<Card sx={{ bgcolor: COLOR_CODE.INK_3, border: `1px solid ${COLOR_CODE.INK_4}` }}>
				<CardContent>
					<Alert severity="success" sx={{ mb: 2 }}>
						<Typography variant="h6" gutterBottom>
							Cảm ơn bạn đã gửi yêu cầu báo giá!
						</Typography>
						<Typography variant="body1">
							Chúng tôi đã nhận được thông tin và sẽ liên hệ với bạn trong thời gian sớm nhất.
							<br />
							Nếu bạn yêu cầu gửi báo giá qua Zalo, vui lòng bật “Nhận tin nhắn từ người lạ” trong
							Cài đặt Zalo (Zalo → Cài đặt → Quyền riêng tư).
							<br />
							Nếu gấp, bạn có thể liên hệ trực tiếp qua số điện thoại <strong>
								0327124321
							</strong>{" "}
							hoặc Zalo{" "}
							<Link href="https://zalo.me/0327124321" target="_blank">
								<strong>0327124321</strong>
							</Link>
							.
						</Typography>
					</Alert>
					<Button
						variant="outlined"
						color="primary"
						onClick={() => {
							journeyRef.current.reset();
							setSubmitSuccess(false);
							if (
								typeof fromQuery === "string" &&
								USAGE_PURPOSE_OPTIONS.some((option) => option.value === fromQuery)
							) {
								setValue("usagePurpose", fromQuery as UsagePurposeValue);
								setValue("quantity", initialQuoteQuantity(fromQuery as UsagePurposeValue));
							}
						}}
						fullWidth
						disabled={isLoading}
					>
						{isLoading ? "Đang xử lý..." : "Gửi yêu cầu khác"}
					</Button>
				</CardContent>
			</Card>
		);
	}

	return (
		<Card>
			<CardContent>
				<Typography variant="h5" fontWeight="bold" gutterBottom>
					Đăng ký nhận báo giá
				</Typography>
				<Typography variant="body2" sx={{ color: "text.secondary" }}>
					Chọn sản phẩm và số lượng bạn cần. INUT sẽ liên hệ tư vấn báo giá.
				</Typography>
				<Typography variant="body2" sx={{ color: "text.secondary", mb: 3 }}>
					Nếu gấp, bạn có thể liên hệ trực tiếp qua số điện thoại <strong>0327124321</strong> hoặc
					Zalo{" "}
					<Link href="https://zalo.me/0327124321" target="_blank">
						<strong>0327124321</strong>
					</Link>
				</Typography>

				<form
					onChangeCapture={() => journeyRef.current.start(usagePurpose)}
					onInvalidCapture={(event) => {
						const field = event.target as HTMLInputElement;
						if (field.validity)
							journeyRef.current.nativeInvalid(usagePurpose, field.name, field.validity);
					}}
					onSubmit={handleSubmit(handleSubmitForm, (invalidFields) => {
						journeyRef.current.validationErrors(usagePurpose, invalidFields);
					})}
				>
					<Grid container spacing={1.5}>
						{/* Usage Purpose */}
						<Grid item xs={12}>
							<Controller
								name="usagePurpose"
								control={control}
								rules={{ required: "Vui lòng chọn mục đích sử dụng" }}
								render={({ field: { onChange, value, ...field } }) => (
									<Autocomplete
										{...field}
										options={USAGE_PURPOSE_OPTIONS}
										getOptionLabel={(option) => option.title}
										value={USAGE_PURPOSE_OPTIONS.find((option) => option.value === value) || null}
										onChange={(_, newValue) => {
											journeyRef.current.start(newValue?.value);
											onChange(newValue ? newValue.value : null);
											if (!quantityEditedRef.current)
												setValue("quantity", initialQuoteQuantity(newValue?.value));
											setValue("deviceModel", "");
											setManualLighterHelp(false);
										}}
										isOptionEqualToValue={(option, value) => option.value === value.value}
										renderInput={(params) => (
											<TextField
												{...params}
												label="Sản phẩm bạn cần *"
												error={!!errors.usagePurpose}
												helperText={errors.usagePurpose?.message}
												placeholder="Tìm kiếm hoặc chọn sản phẩm"
											/>
										)}
										fullWidth
									/>
								)}
							/>
						</Grid>

						{/* Device Model (Conditional) */}
						{usagePurpose && DEVICE_MODEL_PURPOSE.includes(usagePurpose) && (
							<Grid item xs={12} md={6}>
								<Controller
									name="deviceModel"
									control={control}
									render={({ field }) => (
										<TextField
											{...field}
											fullWidth
											label="Model thiết bị (nếu biết)"
											placeholder={"Ví dụ: MacBook Air 13, iPhone 15..."}
											helperText={
												<MuiLink
													target="_blank"
													component={Link}
													href="/blog/huong-dan-xem-doi-may-ten-model-may-tinh-laptop"
												>
													Hướng dẫn xem đời máy, tên model máy tính Laptop
												</MuiLink>
											}
										/>
									)}
								/>
							</Grid>
						)}

						{/* Other Purpose Detail */}
						{usagePurpose === UsagePurposeValue.OTHER && (
							<Grid item xs={12}>
								<Controller
									name="usagePurposeOtherDetail"
									control={control}
									rules={{ required: "Vui lòng mô tả mục đích sử dụng" }}
									render={({ field }) => (
										<TextField
											{...field}
											fullWidth
											multiline
											rows={2}
											label="Vui lòng mô tả mục đích sử dụng *"
											error={!!errors.usagePurposeOtherDetail}
											helperText={errors.usagePurposeOtherDetail?.message}
										/>
									)}
								/>
							</Grid>
						)}

						{/* Quantity */}
						<Grid item xs={12} md={6}>
							<Controller
								name="quantity"
								control={control}
								rules={{
									required: "Vui lòng nhập số lượng",
									min: { value: 1, message: "Số lượng phải lớn hơn hoặc bằng 1" },
									validate: (value) =>
										Number.isInteger(Number(value)) || "Số lượng phải là số nguyên",
								}}
								render={({ field }) => (
									<TextField
										{...field}
										fullWidth
										type="number"
										value={field.value ?? ""}
										onChange={(event) => {
											quantityEditedRef.current = true;
											field.onChange(event);
											setManualLighterHelp(false);
										}}
										label="Số lượng *"
										error={!!errors.quantity}
										helperText={errors.quantity?.message}
										inputProps={{ min: 1, step: 1, inputMode: "numeric" }}
									/>
								)}
							/>
							{quantityChoices.length > 0 && (
								<Stack direction="row" flexWrap="wrap" gap={1} sx={{ mt: 1 }}>
									{quantityChoices.map((choice) => (
										<Chip
											key={choice}
											label={choice}
											clickable
											aria-pressed={Number(quantity) === choice}
											color={Number(quantity) === choice ? "primary" : "default"}
											variant={Number(quantity) === choice ? "filled" : "outlined"}
											onClick={() => {
												journeyRef.current.start(usagePurpose);
												quantityEditedRef.current = true;
												setValue("quantity", choice, { shouldDirty: true, shouldValidate: true });
											}}
										/>
									))}
								</Stack>
							)}
						</Grid>

						{showLighterSuggestion && (
							<Grid item xs={12}>
								<Alert severity="info" sx={{ "& .MuiAlert-message": { width: "100%" } }}>
									<Typography variant="subtitle1" fontWeight="bold" gutterBottom>
										Tự thiết kế bật lửa và đặt hàng online
									</Typography>
									<Typography variant="body2" sx={{ mb: 2 }}>
										Với đơn bật lửa dưới 10 cái, bạn có thể tải ảnh thiết kế có sẵn, xem trước mẫu
										bật lửa và đặt hàng trực tiếp mà không cần chờ báo giá. Bạn có thể điều chỉnh số
										lượng trong giỏ hàng.
									</Typography>
									<Button
										component={Link}
										href="/builder/lighters"
										variant="contained"
										fullWidth
										onClick={() => trackLighterChoice("quote_lighter_open_builder")}
									>
										Tự thiết kế & đặt hàng
									</Button>
									<FormControlLabel
										sx={{ mt: 1, mr: 0 }}
										control={
											<Checkbox
												checked={manualLighterHelp}
												onChange={(_, checked) => {
													setManualLighterHelp(checked);
													trackLighterChoice("quote_lighter_manual_help", checked);
												}}
											/>
										}
										label="Tôi không thể tự thiết kế, cần INUT hỗ trợ và báo giá."
									/>
								</Alert>
							</Grid>
						)}

						{/* Design Status */}
						<Grid item xs={12}>
							<FormControl component="fieldset" error={!!errors.designStatus}>
								<FormLabel component="legend">Bạn đã có thiết kế chưa? *</FormLabel>
								<Controller
									name="designStatus"
									control={control}
									rules={{ required: "Vui lòng chọn trạng thái thiết kế" }}
									render={({ field }) => (
										<RadioGroup {...field}>
											<FormControlLabel
												value={DesignStatusValue.HAVE_DESIGN}
												control={<Radio />}
												label="Đã có thiết kế"
											/>
											<FormControlLabel
												value={DesignStatusValue.NEED_DESIGN_AND_PRINT}
												control={<Radio />}
												label="Cần hỗ trợ thiết kế"
											/>
										</RadioGroup>
									)}
								/>
								{errors.designStatus && (
									<Typography variant="caption" color="error">
										{errors.designStatus.message}
									</Typography>
								)}
							</FormControl>
						</Grid>

						{/* Customer Name */}
						<Grid item xs={12} md={6}>
							<Controller
								name="customerName"
								control={control}
								rules={{ required: "Vui lòng nhập tên khách hàng" }}
								render={({ field }) => (
									<TextField
										{...field}
										fullWidth
										label="Tên khách hàng *"
										error={!!errors.customerName}
										helperText={errors.customerName?.message}
									/>
								)}
							/>
						</Grid>

						{/* Phone */}
						<Grid item xs={12} md={6}>
							<Controller
								name="phone"
								control={control}
								rules={{
									required: "Vui lòng nhập số điện thoại",
									validate: (value) =>
										isValidVietnamesePhone(value) ||
										"Số điện thoại không hợp lệ. Vui lòng nhập số di động 10 số bắt đầu bằng 03, 05, 07, 08 hoặc 09 (ví dụ: 0912345678).",
								}}
								render={({ field }) => (
									<TextField
										{...field}
										fullWidth
										label="Số điện thoại *"
										inputProps={{ inputMode: "tel", maxLength: 20 }}
										error={!!errors.phone || zaloStatus === "not_registered"}
										helperText={
											errors.phone?.message ||
											(zaloStatus === "not_registered"
												? "Số này chưa đăng ký Zalo. Bạn vẫn có thể gửi — chúng tôi sẽ liên hệ qua số điện thoại trực tiếp."
												: undefined)
										}
									/>
								)}
							/>
						</Grid>

						{/* Receive Quote Channel */}
						<Grid item xs={12}>
							<FormControl component="fieldset" error={!!errors.receiveQuoteChannel}>
								<FormLabel component="legend">Nhận bảng báo giá qua kênh *</FormLabel>
								<Controller
									name="receiveQuoteChannel"
									control={control}
									rules={{ required: "Vui lòng chọn kênh nhận báo giá" }}
									render={({ field }) => (
										<RadioGroup {...field} row>
											<FormControlLabel value="zalo" control={<Radio />} label="Zalo" />
											<FormControlLabel value="phone" control={<Radio />} label="Số điện thoại" />
											<FormControlLabel value="other" control={<Radio />} label="Khác" />
										</RadioGroup>
									)}
								/>
								{errors.receiveQuoteChannel && (
									<Typography variant="caption" color="error">
										{errors.receiveQuoteChannel.message}
									</Typography>
								)}
								{receiveQuoteChannel === "zalo" && (
									<Typography variant="caption">
										Để nhận được báo giá qua Zalo, vui lòng bật “Nhận tin nhắn từ người lạ” trong
										Cài đặt Zalo (Zalo → Cài đặt → Quyền riêng tư).
									</Typography>
								)}
							</FormControl>
						</Grid>

						{/* Other Receive Quote Channel Detail */}
						{receiveQuoteChannel === "other" && (
							<Grid item xs={12}>
								<Controller
									name="receiveQuoteChannelOtherDetail"
									control={control}
									rules={{ required: "Vui lòng nhập nền tảng nhận báo giá" }}
									render={({ field }) => (
										<TextField
											{...field}
											fullWidth
											label="Vui lòng nhập link profile của nền tảng *"
											error={!!errors.receiveQuoteChannelOtherDetail}
											helperText={errors.receiveQuoteChannelOtherDetail?.message}
										/>
									)}
								/>
							</Grid>
						)}

						{/* Email */}
						{receiveQuoteChannel === "email" && (
							<Grid item xs={12} md={6}>
								<Controller
									name="email"
									control={control}
									rules={{
										required: "Vui lòng nhập email",
										pattern: {
											value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
											message: "Email không hợp lệ",
										},
									}}
									render={({ field }) => (
										<TextField
											{...field}
											fullWidth
											label="Email *"
											type="email"
											error={!!errors.email}
											helperText={errors.email?.message}
										/>
									)}
								/>
							</Grid>
						)}

						{/* Priority Level */}
						<Grid item xs={12}>
							<Controller
								name="priorityLevel"
								control={control}
								render={({ field }) => (
									<FormControlLabel
										control={
											<Checkbox
												name={field.name}
												checked={field.value === PriorityLevelValue.GAP}
												onChange={(_, checked) => {
													field.onChange(
														checked ? PriorityLevelValue.GAP : PriorityLevelValue.BINH_THUONG
													);
													if (!checked) setValue("urgentDate", "");
												}}
											/>
										}
										label="Tôi cần gấp (chọn ngày cần)"
									/>
								)}
							/>
						</Grid>

						{/* Urgent Date */}
						{priorityLevel === PriorityLevelValue.GAP && (
							<Grid item xs={12} md={6}>
								<Controller
									name="urgentDate"
									control={control}
									rules={{
										required: "Vui lòng chọn ngày bạn cần",
										validate: (value) => {
											if (!value) return true;
											const selectedDate = new Date(value);
											selectedDate.setHours(0, 0, 0, 0);
											const today = new Date();
											today.setHours(0, 0, 0, 0);
											return selectedDate >= today || "Ngày cần không hợp lệ";
										},
									}}
									render={({ field }) => (
										<TextField
											{...field}
											fullWidth
											type="date"
											label="Ngày cần"
											InputLabelProps={{ shrink: true }}
											inputProps={{ min: new Date().toISOString().split("T")[0] }}
											error={!!errors.urgentDate}
											helperText={errors.urgentDate?.message}
										/>
									)}
								/>
							</Grid>
						)}

						<Grid item xs={12}>
							<Button
								type="button"
								aria-expanded={showOptionalDetails}
								aria-controls="quote-optional-details"
								onClick={() => setShowOptionalDetails((visible) => !visible)}
							>
								{showOptionalDetails
									? "Ẩn thông tin bổ sung"
									: "+ Thêm công ty / ghi chú (không bắt buộc)"}
							</Button>
						</Grid>
						<Grid
							item
							xs={12}
							id="quote-optional-details"
							sx={{ display: showOptionalDetails ? "block" : "none" }}
						>
							<Grid container spacing={1.5}>
								{/* Company/Brand */}
								<Grid item xs={12} md={6}>
									<Controller
										name="companyBrand"
										control={control}
										render={({ field }) => (
											<TextField {...field} fullWidth label="Tên Công ty hoặc Brand (nếu có)" />
										)}
									/>
								</Grid>

								{/* Notes */}
								<Grid item xs={12}>
									<Typography variant="body2" sx={{ color: COLOR_CODE.TEXT_MUTED, mb: 1 }}>
										Ghi chú thêm
									</Typography>
									<Controller
										name="notes"
										control={control}
										render={({ field }) => (
											<TextareaAutosize
												{...field}
												minRows={3}
												placeholder="Nhập ghi chú của bạn càng chi tiết INUT báo giá càng nhanh"
												style={{
													width: "100%",
													padding: "12px",
													fontSize: "1rem",
													fontFamily: "inherit",
													borderRadius: "4px",
													border: `1px solid rgba(0,0,0,0.23)`,
													resize: "vertical",
													backgroundColor: "transparent",
													color: "inherit",
												}}
												onFocus={(e) => {
													e.target.style.outlineColor = COLOR_CODE.PRIMARY;
												}}
												onBlur={(e) => {
													e.target.style.outlineColor = "rgba(0,0,0,0.23";
												}}
											/>
										)}
									/>
									<Typography variant="body2">
										Nếu muốn báo giá nhiều sản phẩm, vui lòng điền vào ghi chú thêm cho INUT nha
									</Typography>
								</Grid>
							</Grid>
						</Grid>

						{/* Submit Button */}
						<Grid item xs={12}>
							<Button
								type="submit"
								variant="contained"
								color="primary"
								size="large"
								fullWidth
								disabled={
									isSubmitting || isLoading || (showLighterSuggestion && !manualLighterHelp)
								}
								startIcon={isSubmitting || isLoading ? <CircularProgress size={20} /> : null}
							>
								{isSubmitting || isLoading
									? "Đang gửi..."
									: "Gửi yêu cầu báo giá - Phản hồi trong 15 phút"}
							</Button>
						</Grid>
					</Grid>
				</form>
			</CardContent>
		</Card>
	);
}
