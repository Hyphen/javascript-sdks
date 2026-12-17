import process from "node:process";
import { describe, expect, test, vi } from "vitest";
import { ErrorMessages } from "../src/base-service.js";
import { NetInfo } from "../src/net-info.js";

const validIpAddresses = ["1.1.1.1", "8.8.8.8", "2.2.2.2"];

const invalidIpAddresses = ["256.256.256.256", "123.456.789.0"];

const mixedIpAddresses = [...validIpAddresses, ...invalidIpAddresses];

const testTimeout = 10_000;

describe("NetInfo", () => {
	test("should create an instance of NetInfo", () => {
		const netInfo = new NetInfo();
		expect(netInfo).toBeInstanceOf(NetInfo);
	});

	test("should have default properties", () => {
		const netInfo = new NetInfo();
		expect(netInfo.log).toBeDefined();
		expect(netInfo.cache).toBeDefined();
	});

	test("should allow setting and getting apiKey", () => {
		const netInfo = new NetInfo({ apiKey: "test_api_key1" });
		expect(netInfo.apiKey).toBe("test_api_key1");
		netInfo.apiKey = "test_api_key2";
		expect(netInfo.apiKey).toBe("test_api_key2");
	});

	test("should allow setting and getting baseUri", () => {
		const netInfo = new NetInfo({ baseUri: "https://example.com" });
		expect(netInfo.baseUri).toBe("https://example.com");
		netInfo.baseUri = "https://another-example.com";
		expect(netInfo.baseUri).toBe("https://another-example.com");
	});

	test("should throw an error if apiKey is not set", () => {
		// Ensure that the environment variable is not set for this test
		const originalApiKey = process.env.HYPHEN_API_KEY;
		delete process.env.HYPHEN_API_KEY;
		let didThrow = false;
		try {
			new NetInfo({ throwOnEmitError: true });
		} catch (error) {
			expect(error).toEqual(new Error(ErrorMessages.API_KEY_REQUIRED));
			didThrow = true;
		}

		expect(didThrow).toBe(true);

		// Restore the original environment variable
		if (originalApiKey) {
			process.env.HYPHEN_API_KEY = originalApiKey;
		}
	});

	test("should throw an error if apiKey is set to public api key", () => {
		// Ensure that the environment variable is not set for this test
		const originalApiKey = process.env.HYPHEN_API_KEY;
		delete process.env.HYPHEN_API_KEY;
		let didThrow = false;
		try {
			new NetInfo({
				throwOnEmitError: true,
				apiKey: "public_api_key",
			});
		} catch (error) {
			expect(error).toEqual(
				new Error(ErrorMessages.PUBLIC_API_KEY_SHOULD_NOT_BE_USED),
			);
			didThrow = true;
		}

		expect(didThrow).toBe(true);

		// Restore the original environment variable
		if (originalApiKey) {
			process.env.HYPHEN_API_KEY = originalApiKey;
		}
	});

	test("should fail to fetch IP info without API key", async () => {
		// Ensure that the environment variable is not set for this test
		const originalApiKey = process.env.HYPHEN_API_KEY;
		delete process.env.HYPHEN_API_KEY;
		let didThrow = false;
		try {
			const netInfo = new NetInfo({ throwOnEmitError: true });
			netInfo.apiKey = undefined; // Explicitly set apiKey to undefined
			await netInfo.getIpInfo("1.1.1.1");
		} catch (error) {
			expect(error).toEqual(new Error(ErrorMessages.API_KEY_REQUIRED));
			didThrow = true;
		}

		expect(didThrow).toBe(true);
		// Restore the original environment variable
		if (originalApiKey) {
			process.env.HYPHEN_API_KEY = originalApiKey;
		}
	});

	test(
		"should fetch IP info failure",
		async () => {
			// API key should be set in the environment variable HYPHEN_API_KEY
			const netInfo = new NetInfo();
			netInfo.on("error", () => {});
			const invalidIpAddress =
				invalidIpAddresses[
					Math.floor(Math.random() * invalidIpAddresses.length)
				];
			const ipInfo = await netInfo.getIpInfo(invalidIpAddress);
			expect(ipInfo).toBeDefined();
			expect(ipInfo).toHaveProperty("ip", invalidIpAddress);
			expect(ipInfo).toHaveProperty("type");
		},
		testTimeout,
	);

	test("should fetch IP info successfully", async () => {
		// API key should be set in the environment variable HYPHEN_API_KEY
		const netInfo = new NetInfo();
		const validIpAddress =
			validIpAddresses[Math.floor(Math.random() * validIpAddresses.length)];
		const ipInfo = await netInfo.getIpInfo(validIpAddress);
		expect(ipInfo).toBeDefined();
		expect(ipInfo).toHaveProperty("ip", validIpAddress);
		expect(ipInfo).toHaveProperty("location");
	});

	test("should fetch multiple IP infos successfully", async () => {
		// API key should be set in the environment variable HYPHEN_API_KEY
		const netInfo = new NetInfo();
		const ipInfos = await netInfo.getIpInfos(mixedIpAddresses);
		expect(ipInfos).toBeDefined();
		expect(ipInfos.length).toBe(mixedIpAddresses.length);
		for (const [index, ipInfo] of ipInfos.entries()) {
			if (validIpAddresses.includes(mixedIpAddresses[index])) {
				expect(ipInfo).toHaveProperty("ip", mixedIpAddresses[index]);
				expect(ipInfo).toHaveProperty("location");
			} else {
				expect(ipInfo).toHaveProperty("type");
			}
		}
	});

	test("should handle empty IP array gracefully", async () => {
		const netInfo = new NetInfo();
		netInfo.on("error", () => {});
		const ipInfos = await netInfo.getIpInfos([]);
		expect(ipInfos).toBeDefined();
		expect(ipInfos.length).toBe(0);
	});

	test.each(["../../api/secret", "1.1.1.1?x=1", "..\\..\\@evil.com"])(
		"does not send the API key for the IP string %s",
		async (ip) => {
			const netInfo = new NetInfo({ apiKey: "test_api_key" });
			const getSpy = vi.spyOn(netInfo, "get");

			const ipInfo = await netInfo.getIpInfo(ip);

			expect(getSpy).not.toHaveBeenCalled();
			expect(ipInfo).toEqual({
				ip,
				type: "error",
				errorMessage: "IP address is invalid.",
			});
		},
	);

	test("requests one encoded IPv6 address with the API key", async () => {
		const netInfo = new NetInfo({
			apiKey: "test_api_key",
			baseUri: "https://net.info",
		});
		const getSpy = vi.spyOn(netInfo, "get").mockResolvedValue({
			data: { ip: "::1" },
			status: 200,
			statusText: "OK",
			headers: {},
			config: {},
		});

		const ipInfo = await netInfo.getIpInfo("::1");

		expect(getSpy).toHaveBeenCalledWith("https://net.info/ip/%3A%3A1", {
			headers: {
				accept: "application/json",
				"content-type": "application/json",
				"x-api-key": "test_api_key",
			},
		});
		expect(ipInfo).toHaveProperty("ip", "::1");
	});

	test("returns an error when the IP service rejects the address", async () => {
		const netInfo = new NetInfo({
			apiKey: "test_api_key",
			baseUri: "https://net.info",
		});
		vi.spyOn(netInfo, "get").mockResolvedValue({
			data: {},
			status: 400,
			statusText: "Bad Request",
			headers: {},
			config: {},
		});

		const ipInfo = await netInfo.getIpInfo("1.1.1.1");

		expect(ipInfo).toEqual({
			ip: "1.1.1.1",
			type: "error",
			errorMessage: "Failed to fetch ip info: Bad Request",
		});
	});

	test("should return an error result when the request throws", async () => {
		const netInfo = new NetInfo({ apiKey: "test_api_key" });
		netInfo.on("error", () => {});
		// With @cacheable/net returning non-2xx responses instead of throwing,
		// force a thrown error to exercise the catch path.
		netInfo.get = vi.fn().mockRejectedValue(new Error("network down"));
		const ipInfo = await netInfo.getIpInfo("1.1.1.1");
		expect(ipInfo).toHaveProperty("ip", "1.1.1.1");
		expect(ipInfo).toHaveProperty("type", "error");
		expect(ipInfo).toHaveProperty("errorMessage", "network down");
	});
});
