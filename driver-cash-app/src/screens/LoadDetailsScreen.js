import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Animated,
  StatusBar,
  Platform,
} from 'react-native';
import { 
  Package, 
  ChevronUp, 
  ChevronDown, 
  User, 
  Users, 
  Truck, 
  Play, 
  ArrowLeft,
  MapPin,
  FileText,
  ShoppingCart,
  Clipboard
} from 'lucide-react-native';
import { getDriverCurrentLoad, startDriverLoad } from '../services/driverLoadService';
import { getStoredUser } from '../services/authService';

export default function LoadDetailsScreen({ navigation, route }) {
  const [load, setLoad] = useState(route.params?.driverLoad || null);
  const [loading, setLoading] = useState(!route.params?.driverLoad);
  const [refreshing, setRefreshing] = useState(false);
  const [starting, setStarting] = useState(false);
  
  // Animation
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!load) {
      fetchLoadDetails();
    }
    
    // Start animation
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 400,
      useNativeDriver: true,
    }).start();
  }, []);

  const fetchLoadDetails = async () => {
    try {
      setLoading(true);
      const user = await getStoredUser();
      if (user) {
        const response = await getDriverCurrentLoad(user._id);
        setLoad(response.driverLoad);
      }
    } catch (error) {
      console.error('Error fetching load:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchLoadDetails();
  };

  const handleStartDelivery = async () => {
    if (!load) return;
    
    try {
      setStarting(true);
      await startDriverLoad(load._id);
      // Refresh to get updated status
      await fetchLoadDetails();
    } catch (error) {
      console.error('Error starting delivery:', error);
      alert(error.response?.data?.message || 'Failed to start delivery');
    } finally {
      setStarting(false);
    }
  };

  const formatCurrency = (amount) => {
    return `₹${(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#000000" />
        <Text style={styles.loadingText}>Loading load details...</Text>
      </View>
    );
  }

  // PickList Dropdown Component
  const PickListDropdown = ({ items, formatCurrency }) => {
    const [isExpanded, setIsExpanded] = useState(false);
    
    const totalValue = items.reduce((sum, item) => sum + ((item.sellQty || 0) * (item.mrp || 0)), 0);
    
    return (
      <View style={styles.section}>
        <TouchableOpacity 
          style={styles.dropdownHeader}
          onPress={() => setIsExpanded(!isExpanded)}
        >
          <View style={styles.dropdownHeaderLeft}>
            <View style={styles.dropdownTitleRow}>
              <Package size={16} color="#374151" strokeWidth={1.75} />
              <Text style={styles.sectionTitle}>Picklist Items ({items.length})</Text>
            </View>
            <Text style={styles.dropdownSubtitle}>Total: {formatCurrency(totalValue)}</Text>
          </View>
          {isExpanded ? (
            <ChevronUp size={18} color="#6B7280" strokeWidth={1.75} />
          ) : (
            <ChevronDown size={18} color="#6B7280" strokeWidth={1.75} />
          )}
        </TouchableOpacity>
        
        {isExpanded && (
          <View style={styles.itemsCard}>
            {items.map((item, idx) => (
              <View key={idx} style={styles.itemRow}>
                <View style={styles.itemIndex}>
                  <Text style={styles.itemIndexText}>{idx + 1}</Text>
                </View>
                <View style={styles.itemDetails}>
                  <Text style={styles.itemName}>{item.itemName}</Text>
                  <Text style={styles.itemMeta}>
                    Qty: <Text style={styles.itemQty}>{item.sellQty || 0}</Text> | MRP: {formatCurrency(item.mrp)}
                  </Text>
                </View>
                <Text style={styles.itemTotal}>
                  {formatCurrency((item.sellQty || 0) * (item.mrp || 0))}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>
    );
  };

  if (!load) {
    return (
      <View style={styles.emptyContainer}>
        <View style={styles.emptyIconWrapper}>
          <Package size={48} color="#9CA3AF" strokeWidth={1.5} />
        </View>
        <Text style={styles.emptyText}>No active load found</Text>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <ArrowLeft size={18} color="#FFFFFF" strokeWidth={1.75} style={{ marginRight: 8 }} />
          <Text style={styles.backButtonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Group manual products by party
  const productsByParty = (load.manualProducts || []).reduce((acc, product) => {
    const partyKey = product.partyName || 'Unknown Party';
    if (!acc[partyKey]) {
      acc[partyKey] = {
        partyType: product.partyType,
        products: []
      };
    }
    acc[partyKey].products.push(product);
    return acc;
  }, {});

  return (
    <Animated.ScrollView
      style={[styles.container, { opacity: fadeAnim }]}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#000000']} />
      }
    >
      {/* Header Card */}
      <View style={styles.headerCard}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.loadNumber}>{load.loadNumber || 'Load'}</Text>
            <Text style={styles.loadDate}>{formatDate(load.scheduledDate || load.loadDate)}</Text>
          </View>
          <View style={[
            styles.statusBadge,
            load.status === 'InProgress' ? styles.statusInProgress : styles.statusAssigned
          ]}>
            <Text style={[
              styles.statusText,
              load.status === 'InProgress' ? styles.statusTextInProgress : styles.statusTextAssigned
            ]}>
              {load.status === 'InProgress' ? 'In Progress' : 'Assigned'}
            </Text>
          </View>
        </View>

        {/* Total Expected Collection - Grand Total */}
        <View style={styles.totalSection}>
          <Text style={styles.totalLabel}>Total Expected Collection</Text>
          <Text style={styles.totalValue}>
            {formatCurrency(
              load.grandTotals?.totalExpectedCollection || 
              load.totalValue || 
              (load.pickListTotals?.totalMrpValue || 0) + 
              (load.manualProductsTotals?.totalValue || 0) + 
              (load.counterSalesTotals?.totalAmount || 0)
            )}
          </Text>
        </View>

        {/* Collection Breakdown */}
        <View style={styles.collectionBreakdown}>
          <View style={styles.breakdownRow}>
            <View style={styles.breakdownItem}>
              <Text style={styles.breakdownLabel}>Picklist</Text>
              <Text style={styles.breakdownValue}>
                {formatCurrency(load.pickListId?.totalCollected || load.pickListTotals?.totalCollected || load.pickListTotals?.totalMrpValue || 0)}
              </Text>
            </View>
            <View style={styles.breakdownItem}>
              <Text style={styles.breakdownLabel}>Manual</Text>
              <Text style={styles.breakdownValue}>
                {formatCurrency(load.manualProductsTotals?.totalValue || 0)}
              </Text>
            </View>
            <View style={styles.breakdownItem}>
              <Text style={styles.breakdownLabel}>Counter</Text>
              <Text style={styles.breakdownValue}>
                {formatCurrency(load.counterSalesTotals?.totalAmount || 0)}
              </Text>
            </View>
          </View>
        </View>

        {/* Start Delivery Button */}
        {load.status === 'Assigned' && (
          <TouchableOpacity
            style={styles.startButton}
            onPress={handleStartDelivery}
            disabled={starting}
          >
            <Text style={styles.startButtonText}>
              {starting ? 'Starting...' : 'Start Delivery'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Picklist Info */}
      {load.pickListId && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Picklist Info</Text>
          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Picklist #:</Text>
              <Text style={styles.infoValue}>{load.pickListId.pickListNumber || 'N/A'}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Vehicle:</Text>
              <Text style={styles.infoValue}>{load.pickListId.vehicleNumber || 'N/A'}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Route:</Text>
              <Text style={styles.infoValue}>{load.pickListId.route || 'N/A'}</Text>
            </View>
            {load.pickListId.salesMan && (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Salesman:</Text>
                <Text style={styles.infoValue}>{load.pickListId.salesMan}</Text>
              </View>
            )}
            {/* Expected Collection from PDF - Use totalCollected as primary */}
            {(load.pickListId.totalCollected || load.pickListId.expectedCollection) > 0 && (
              <View style={[styles.infoRow, styles.highlightRow]}>
                <Text style={styles.infoLabel}>Expected Collection:</Text>
                <Text style={[styles.infoValue, styles.moneyValue]}>
                  {formatCurrency(load.pickListId.totalCollected || load.pickListId.expectedCollection)}
                </Text>
              </View>
            )}
            {/* Total Collected from PDF */}
            {load.pickListId.totalCollected > 0 && (
              <View style={[styles.infoRow, styles.highlightRow]}>
                <Text style={styles.infoLabel}>Total Collected:</Text>
                <Text style={[styles.infoValue, styles.moneyGreen]}>
                  {formatCurrency(load.pickListId.totalCollected)}
                </Text>
              </View>
            )}
            {/* Items & Quantities */}
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Total Items:</Text>
              <Text style={styles.infoValue}>
                {load.pickListTotals?.totalItems || load.pickListItems?.length || 0}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Sell Qty:</Text>
              <Text style={styles.infoValue}>{load.pickListTotals?.totalSellQty || 0}</Text>
            </View>
          </View>
        </View>
      )}

      {/* Summary Stats - Value Based */}
      <View style={styles.statsRow}>
        <View style={[styles.statCard, styles.statPicklist]}>
          <Text style={styles.statValue}>
            {formatCurrency(load.pickListId?.totalCollected || load.pickListTotals?.totalCollected || load.pickListTotals?.totalMrpValue || 0)}
          </Text>
          <Text style={styles.statLabel}>Picklist Value</Text>
          <Text style={styles.statSubLabel}>{load.pickListItems?.length || 0} items</Text>
        </View>
        <View style={[styles.statCard, styles.statManual]}>
          <Text style={styles.statValue}>
            {formatCurrency(load.manualProductsTotals?.totalValue || 0)}
          </Text>
          <Text style={styles.statLabel}>Manual Value</Text>
          <Text style={styles.statSubLabel}>{load.manualProducts?.length || 0} products</Text>
        </View>
        <View style={[styles.statCard, styles.statCounter]}>
          <Text style={styles.statValue}>
            {formatCurrency(load.counterSalesTotals?.totalAmount || 0)}
          </Text>
          <Text style={styles.statLabel}>Counter Value</Text>
          <Text style={styles.statSubLabel}>{load.counterSaleOrders?.length || 0} orders</Text>
        </View>
      </View>

      {/* Picklist Items - Collapsible Dropdown */}
      {(load.pickListItems || []).length > 0 && (
        <PickListDropdown 
          items={load.pickListItems} 
          formatCurrency={formatCurrency}
        />
      )}

      {/* Manual Products by Party */}
      {Object.keys(productsByParty).length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Manual Products - Delivery Details</Text>
          
          {Object.entries(productsByParty).map(([partyName, data], partyIdx) => (
            <View key={partyIdx} style={styles.partyCard}>
              <View style={styles.partyHeader}>
                <View style={[
                  styles.partyTypeBadge,
                  data.partyType === 'Wholesaler' ? styles.wholesalerBadge : styles.retailerBadge
                ]}>
                  <Text style={[
                    styles.partyTypeText,
                    data.partyType === 'Wholesaler' ? styles.wholesalerText : styles.retailerText
                  ]}>
                    {data.partyType === 'Wholesaler' ? 'Wholesaler' : 'Retailer'}
                  </Text>
                </View>
                <Text style={styles.partyName}>{partyName}</Text>
              </View>
              
              <View style={styles.partyProducts}>
                {data.products.map((product, prodIdx) => (
                  <View key={prodIdx} style={styles.productRow}>
                    <View style={styles.productInfo}>
                      <Text style={styles.productName}>{product.productName}</Text>
                      {product.productCode && (
                        <Text style={styles.productCode}>Code: {product.productCode}</Text>
                      )}
                    </View>
                    <View style={styles.productQtyPrice}>
                      <Text style={styles.productQty}>×{product.quantity}</Text>
                      <Text style={styles.productPrice}>{formatCurrency(product.mrp)}</Text>
                    </View>
                  </View>
                ))}
              </View>
              
              <View style={styles.partyTotal}>
                <Text style={styles.partyTotalLabel}>Total for {partyName}:</Text>
                <Text style={styles.partyTotalValue}>
                  {formatCurrency(data.products.reduce((sum, p) => sum + (p.quantity * p.mrp), 0))}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Counter Sale Orders */}
      {(load.counterSaleOrders || []).length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Counter Sale Orders ({load.counterSaleOrders.length})</Text>
          
          {load.counterSaleOrders.map((order, idx) => {
            const orderData = order.orderId || order;
            return (
              <View key={idx} style={styles.counterSaleCard}>
                <View style={styles.counterSaleHeader}>
                  <Text style={styles.counterSaleNumber}>
                    {orderData.orderNumber || order.orderNumber || `Order ${idx + 1}`}
                  </Text>
                  <Text style={styles.counterSaleAmount}>
                    {formatCurrency(orderData.totalAmount || order.totalAmount)}
                  </Text>
                </View>
                <View style={styles.counterSaleCustomer}>
                  <User size={14} color="#6B7280" strokeWidth={1.75} style={{ marginRight: 6 }} />
                  <Text style={styles.customerName}>
                    {orderData.customerName || order.customerName || 'Walk-in Customer'}
                  </Text>
                </View>
                {orderData.customerPhone && (
                  <Text style={styles.customerPhone}>{orderData.customerPhone}</Text>
                )}
                {orderData.customerAddress && (
                  <Text style={styles.customerAddress}>{orderData.customerAddress}</Text>
                )}
                
                {/* Order Items */}
                {(orderData.items || order.items || []).length > 0 && (
                  <View style={styles.orderItems}>
                    <Text style={styles.orderItemsTitle}>Items:</Text>
                    {(orderData.items || order.items).map((item, itemIdx) => (
                      <View key={itemIdx} style={styles.orderItemRow}>
                        <Text style={styles.orderItemName} numberOfLines={1}>
                          {item.productName || item.name}
                        </Text>
                        <Text style={styles.orderItemQty}>×{item.quantity}</Text>
                        <Text style={styles.orderItemPrice}>
                          {formatCurrency(item.price || item.mrp)}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}

      {/* Assigned Parties */}
      {(load.assignedParties || []).length > 0 && (
        <View style={styles.section}>
          <View style={styles.sectionTitleRow}>
            <Users size={16} color="#374151" strokeWidth={1.75} />
            <Text style={styles.sectionTitle}>Assigned Parties ({load.assignedParties.length})</Text>
          </View>
          <View style={styles.partiesGrid}>
            {load.assignedParties.map((party, idx) => (
              <View key={idx} style={styles.partyChip}>
                <Text style={styles.partyChipText}>
                  {party.partyName || party.partyId?.name || `Party ${idx + 1}`}
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Bottom Padding */}
      <View style={{ height: 30 }} />
    </Animated.ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  loadingText: {
    marginTop: 16,
    color: '#6B7280',
    fontSize: 14,
    fontWeight: '500',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 24,
  },
  emptyIconWrapper: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  emptyText: {
    fontSize: 16,
    color: '#6B7280',
    marginBottom: 24,
    fontWeight: '500',
  },
  backButton: {
    backgroundColor: '#000000',
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 15,
  },

  // Header Card
  headerCard: {
    backgroundColor: '#FFFFFF',
    margin: 16,
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 18,
  },
  loadNumber: {
    fontSize: 20,
    fontWeight: '700',
    color: '#000000',
  },
  loadDate: {
    fontSize: 13,
    color: '#6B7280',
    marginTop: 4,
    fontWeight: '500',
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  statusAssigned: {
    backgroundColor: '#F3F4F6',
  },
  statusInProgress: {
    backgroundColor: '#000000',
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  statusTextAssigned: {
    color: '#374151',
  },
  statusTextInProgress: {
    color: '#FFFFFF',
  },
  totalSection: {
    backgroundColor: '#000000',
    padding: 18,
    alignItems: 'center',
    marginBottom: 16,
    borderRadius: 12,
  },
  totalLabel: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.6)',
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontWeight: '600',
  },
  totalValue: {
    fontSize: 28,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  
  // Collection Breakdown
  collectionBreakdown: {
    backgroundColor: '#F9FAFB',
    padding: 14,
    marginBottom: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  breakdownItem: {
    flex: 1,
    alignItems: 'center',
  },
  breakdownLabel: {
    fontSize: 10,
    color: '#6B7280',
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontWeight: '600',
  },
  breakdownValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#000000',
  },
  
  startButton: {
    backgroundColor: '#000000',
    paddingVertical: 16,
    alignItems: 'center',
    borderRadius: 12,
  },
  startButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },

  // Section
  section: {
    marginHorizontal: 16,
    marginBottom: 18,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#374151',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },

  // Info Card
  infoCard: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  infoLabel: {
    fontSize: 13,
    color: '#6B7280',
    fontWeight: '500',
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#000000',
  },
  highlightRow: {
    backgroundColor: '#F9FAFB',
    marginHorizontal: -16,
    paddingHorizontal: 16,
    borderBottomColor: '#E5E7EB',
  },
  moneyValue: {
    color: '#000000',
    fontWeight: '700',
  },
  moneyGreen: {
    color: '#059669',
    fontWeight: '700',
  },

  // Stats Row
  statsRow: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 18,
    gap: 10,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    padding: 16,
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  statPicklist: {
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
  },
  statManual: {
    borderColor: '#000000',
    backgroundColor: '#000000',
  },
  statCounter: {
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
  },
  statValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#000000',
  },
  statLabel: {
    fontSize: 10,
    color: '#6B7280',
    marginTop: 6,
    textAlign: 'center',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontWeight: '600',
  },
  statSubLabel: {
    fontSize: 10,
    color: '#9CA3AF',
    marginTop: 3,
    fontWeight: '500',
  },

  // Items Card
  itemsCard: {
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  itemIndex: {
    width: 30,
    height: 30,
    backgroundColor: '#F3F4F6',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  itemIndexText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6B7280',
  },
  itemDetails: {
    flex: 1,
  },
  itemName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000000',
    marginBottom: 3,
  },
  itemMeta: {
    fontSize: 12,
    color: '#6B7280',
    fontWeight: '500',
  },
  itemQty: {
    fontWeight: '700',
    color: '#000000',
  },
  itemTotal: {
    fontSize: 14,
    fontWeight: '700',
    color: '#000000',
  },

  // Party Card (Manual Products)
  partyCard: {
    backgroundColor: '#FFFFFF',
    marginBottom: 12,
    overflow: 'hidden',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  partyHeader: {
    backgroundColor: '#F9FAFB',
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  partyTypeBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginBottom: 8,
    borderRadius: 6,
  },
  wholesalerBadge: {
    backgroundColor: '#000000',
  },
  retailerBadge: {
    backgroundColor: '#F3F4F6',
  },
  partyTypeText: {
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  wholesalerText: {
    color: '#FFFFFF',
  },
  retailerText: {
    color: '#374151',
  },
  partyName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#000000',
  },
  partyProducts: {
    padding: 14,
  },
  productRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  productInfo: {
    flex: 1,
  },
  productName: {
    fontSize: 14,
    fontWeight: '500',
    color: '#000000',
  },
  productCode: {
    fontSize: 11,
    color: '#9CA3AF',
    fontWeight: '500',
    marginTop: 2,
  },
  productQtyPrice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  productQty: {
    fontSize: 14,
    fontWeight: '700',
    color: '#000000',
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  productPrice: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000000',
    minWidth: 70,
    textAlign: 'right',
  },
  partyTotal: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#000000',
    padding: 14,
  },
  partyTotalLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  partyTotalValue: {
    fontSize: 17,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  // Counter Sale Card
  counterSaleCard: {
    backgroundColor: '#FFFFFF',
    marginBottom: 12,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  counterSaleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  counterSaleNumber: {
    fontSize: 16,
    fontWeight: '700',
    color: '#000000',
  },
  counterSaleAmount: {
    fontSize: 17,
    fontWeight: '700',
    color: '#000000',
  },
  counterSaleCustomer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  customerName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
  },
  customerPhone: {
    fontSize: 13,
    color: '#6B7280',
    marginLeft: 20,
    marginBottom: 3,
    fontWeight: '500',
  },
  customerAddress: {
    fontSize: 13,
    color: '#6B7280',
    marginLeft: 20,
    fontWeight: '500',
  },
  orderItems: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  orderItemsTitle: {
    fontSize: 11,
    fontWeight: '600',
    color: '#6B7280',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  orderItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  orderItemName: {
    flex: 1,
    fontSize: 13,
    color: '#000000',
    fontWeight: '500',
  },
  orderItemQty: {
    fontSize: 13,
    fontWeight: '600',
    color: '#000000',
    marginHorizontal: 10,
  },
  orderItemPrice: {
    fontSize: 13,
    fontWeight: '600',
    color: '#000000',
    minWidth: 60,
    textAlign: 'right',
  },

  // Parties Grid
  partiesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  partyChip: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  partyChipText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#374151',
  },
  
  // Dropdown styles
  dropdownHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 10,
  },
  dropdownHeaderLeft: {
    flex: 1,
  },
  dropdownTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dropdownSubtitle: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 4,
    fontWeight: '500',
  },
});
