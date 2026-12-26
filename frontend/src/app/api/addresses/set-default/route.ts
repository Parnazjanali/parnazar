import { NextResponse } from "next/server";
import PocketBase from "pocketbase";
import { getInternalPbUrl, verifyRequestAuth } from "@/lib/server-auth";
import { escapePbFilterValue } from "@/lib/sms-auth-store";

type AddressRecord = {
  id: string;
  collectionId: string;
  collectionName: string;
  created: string;
  updated: string;
  user: string;
  title?: string;
  receiverName: string;
  phone: string;
  province: string;
  city: string;
  postalCode: string;
  address: string;
  isDefault: boolean;
};

type SetDefaultBody = {
  addressId?: string;
};

export async function POST(request: Request) {
  try {
    const auth = await verifyRequestAuth(request);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const pb = new PocketBase(getInternalPbUrl());
    pb.authStore.save(auth.token, auth.record as any);

    let body: SetDefaultBody;
    try {
      body = (await request.json()) as SetDefaultBody;
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const addressId = body.addressId?.trim();
    if (!addressId) {
      return NextResponse.json(
        { error: "addressId is required" },
        { status: 400 },
      );
    }

    const currentUserId = String(auth.record.id || "");

    let targetAddress: AddressRecord;
    try {
      targetAddress = await pb
        .collection("addresses")
        .getOne<AddressRecord>(addressId, { requestKey: null });
    } catch {
      return NextResponse.json({ error: "Address not found" }, { status: 404 });
    }

    if (targetAddress.user !== currentUserId && !auth.isAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const safeUserId = escapePbFilterValue(targetAddress.user);
    const existingDefaultAddresses = await pb
      .collection("addresses")
      .getFullList<AddressRecord>({
        filter: `user = "${safeUserId}" && isDefault = true`,
        sort: "-created",
        requestKey: null,
      });

    await Promise.all(
      existingDefaultAddresses
        .filter((address: AddressRecord) => address.id !== targetAddress.id)
        .map((address: AddressRecord) =>
          pb.collection("addresses").update<AddressRecord>(address.id, {
            isDefault: false,
          }),
        ),
    );

    const updatedTargetAddress = await pb
      .collection("addresses")
      .update<AddressRecord>(targetAddress.id, {
        isDefault: true,
      });

    return NextResponse.json({
      success: true,
      address: updatedTargetAddress,
    });
  } catch (error) {
    console.error("set-default address error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
