import { Global, Module } from "@nestjs/common";
import { DiscoveryModule } from "@nestjs/core";

import { RpcDispatcher } from "./rpc-dispatcher";

@Global()
@Module({
  imports: [DiscoveryModule],
  providers: [RpcDispatcher],
})
export class RpcModule {}
